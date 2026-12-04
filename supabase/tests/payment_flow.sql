-- End-to-end down payment flow: request, guest reference, staff verification,
-- confirmation, overlap rejection and expiry. Everything runs inside
-- BEGIN ... ROLLBACK, so nothing is kept. Run the whole file at once.
-- A failed step raises "FAILED: ..."; success returns one row, 'payment flow passed'.
-- Needs an active guest, an active admin and an active unit.

BEGIN;

CREATE FUNCTION pg_temp.act_as(p_user uuid) RETURNS void LANGUAGE sql AS $f$
  SELECT set_config('request.jwt.claims',
    json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$f$;

DO $run$
DECLARE
  v_guest uuid;
  v_admin uuid;
  v_unit uuid;
  v_rules public.booking_rules%ROWTYPE;
  v_start date;
  v_first uuid;
  v_second uuid;
  v_stale uuid;
  v_row public.reservations%ROWTYPE;
BEGIN
  SELECT id INTO v_guest FROM public.profiles WHERE role = 'guest' AND is_active ORDER BY created_at LIMIT 1;
  SELECT id INTO v_admin FROM public.profiles WHERE role IN ('admin', 'super_admin') AND is_active LIMIT 1;
  SELECT id INTO v_unit FROM public.units WHERE is_active ORDER BY name LIMIT 1;
  SELECT * INTO v_rules FROM public.booking_rules WHERE id = true;
  IF v_guest IS NULL OR v_admin IS NULL OR v_unit IS NULL THEN
    RAISE EXCEPTION 'Missing fixture: need a guest, an admin and an active unit';
  END IF;
  -- Far enough ahead to be free, still inside the booking window.
  v_start := (now() AT TIME ZONE 'Asia/Manila')::date + LEAST(v_rules.max_advance_days - 20, 300);

  -- 1. Two requests for the same dates: pending requests do not block.
  PERFORM pg_temp.act_as(v_guest);
  v_first := public.create_reservation_request(v_unit, v_start, v_start + 2, 1, p_terms_version => 'test');
  v_second := public.create_reservation_request(v_unit, v_start, v_start + 2, 1, p_terms_version => 'test');
  SELECT * INTO v_row FROM public.reservations WHERE id = v_first;
  IF v_row.status <> 'pending' OR v_row.terms_accepted_at IS NULL OR v_row.deposit_amount <> v_rules.deposit_amount THEN
    RAISE EXCEPTION 'FAILED: new request is not a pending row with consent and down payment';
  END IF;

  -- 2. Guest sends a reference; it is cleaned and the request stays unpaid.
  PERFORM public.submit_deposit_reference(v_first, 'GCash', '1234 567 890123');
  SELECT * INTO v_row FROM public.reservations WHERE id = v_first;
  IF v_row.payment_reference <> '1234567890123' OR v_row.paid_at IS NOT NULL OR v_row.status <> 'pending' THEN
    RAISE EXCEPTION 'FAILED: guest reference was not stored as unverified';
  END IF;

  -- 3. Staff cannot confirm before verifying the payment.
  PERFORM pg_temp.act_as(v_admin);
  BEGIN
    PERFORM public.confirm_reservation(v_first);
    RAISE EXCEPTION 'FAILED: unpaid request was confirmed';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE 'FAILED:%' THEN RAISE; END IF;
  END;

  -- 4. Verify, then confirm.
  PERFORM public.record_deposit(v_first, 'GCash', '1234567890123', v_rules.deposit_amount);
  PERFORM public.confirm_reservation(v_first);
  SELECT * INTO v_row FROM public.reservations WHERE id = v_first;
  IF v_row.status <> 'confirmed' OR v_row.paid_at IS NULL THEN
    RAISE EXCEPTION 'FAILED: paid request was not confirmed';
  END IF;

  -- 5. The other request for the same dates cannot also be confirmed.
  BEGIN
    PERFORM public.record_deposit(v_second, 'Bank transfer', 'FT123456', v_rules.deposit_amount);
    PERFORM public.confirm_reservation(v_second);
    RAISE EXCEPTION 'FAILED: overlapping request was confirmed';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE 'FAILED:%' THEN RAISE; END IF;
  END;

  -- 6. An unpaid request expires after the configured hours.
  PERFORM pg_temp.act_as(v_guest);
  v_stale := public.create_reservation_request(v_unit, v_start + 5, v_start + 6, 1, p_terms_version => 'test');
  -- Backdate it outside any user session, so the guest update guard does not apply.
  PERFORM set_config('request.jwt.claims', '', true);
  UPDATE public.reservations
  SET created_at = now() - make_interval(hours => v_rules.pending_expiry_hours + 1)
  WHERE id = v_stale;
  PERFORM pg_temp.act_as(v_admin);
  PERFORM public.expire_stale_requests();
  SELECT * INTO v_row FROM public.reservations WHERE id = v_stale;
  IF v_row.status <> 'cancelled' THEN
    RAISE EXCEPTION 'FAILED: stale request did not expire';
  END IF;
END;
$run$;

SELECT 'payment flow passed' AS result;

ROLLBACK;
