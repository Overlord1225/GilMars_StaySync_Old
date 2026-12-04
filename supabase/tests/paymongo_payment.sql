-- Online down payment RPC. Runs inside BEGIN ... ROLLBACK; run the whole file.
-- Success returns one row, 'paymongo payment passed'.
-- Needs an active guest, an active admin or super admin and an active unit.

BEGIN;

CREATE FUNCTION pg_temp.act_as(p_user uuid) RETURNS void LANGUAGE sql AS $f$
  SELECT set_config('request.jwt.claims',
    CASE WHEN p_user IS NULL THEN ''
    ELSE json_build_object('sub', p_user, 'role', 'authenticated')::text END, true);
$f$;

CREATE TEMP TABLE fixture (guest uuid, admin uuid) ON COMMIT DROP;
GRANT SELECT ON fixture TO authenticated, anon;

DO $run$
DECLARE
  v_guest uuid; v_admin uuid; v_unit uuid; v_d date;
  a uuid; b uuid; c uuid;
  v_row public.reservations%ROWTYPE;
BEGIN
  SELECT id INTO v_guest FROM public.profiles WHERE role = 'guest' AND is_active ORDER BY created_at LIMIT 1;
  SELECT id INTO v_admin FROM public.profiles WHERE role IN ('admin', 'super_admin') AND is_active LIMIT 1;
  SELECT id INTO v_unit FROM public.units WHERE is_active ORDER BY name LIMIT 1;
  IF v_guest IS NULL OR v_admin IS NULL OR v_unit IS NULL THEN
    RAISE EXCEPTION 'Missing fixture: need a guest, an admin and an active unit';
  END IF;
  SELECT (now() AT TIME ZONE 'Asia/Manila')::date + LEAST(max_advance_days - 30, 300)
  INTO v_d FROM public.booking_rules WHERE id = true;
  INSERT INTO fixture VALUES (v_guest, v_admin);

  PERFORM pg_temp.act_as(v_guest);
  a := public.create_reservation_request(v_unit, v_d, v_d + 2, 1, p_terms_version => 'test');
  b := public.create_reservation_request(v_unit, v_d, v_d + 2, 1, p_terms_version => 'test');
  c := public.create_reservation_request(v_unit, v_d + 5, v_d + 6, 1, p_terms_version => 'test');
  PERFORM pg_temp.act_as(NULL);
  INSERT INTO public.payment_checkouts (session_id, reservation_id, amount_centavos) VALUES
    ('cs_t1', a, 100000), ('cs_t2', a, 100000), ('cs_t3', b, 100000), ('cs_t4', c, 100000);

  BEGIN
    PERFORM public.record_checkout_payment('cs_t1', 'pay_t1', 100, 'GCash', now());
    RAISE EXCEPTION 'FAILED: wrong amount accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  IF public.record_checkout_payment('cs_t1', 'pay_t1', 100000, 'GCash', now()) <> 'confirmed' THEN
    RAISE EXCEPTION 'FAILED: payment did not confirm';
  END IF;
  SELECT * INTO v_row FROM public.reservations WHERE id = a;
  IF v_row.status <> 'confirmed' OR v_row.paid_at IS NULL
     OR v_row.payment_reference <> 'pay_t1' OR v_row.payment_method <> 'GCash' THEN
    RAISE EXCEPTION 'FAILED: reservation not recorded';
  END IF;
  IF public.record_checkout_payment('cs_t1', 'pay_t1', 100000, 'GCash', now()) <> 'duplicate' THEN
    RAISE EXCEPTION 'FAILED: repeat event changed something';
  END IF;
  IF public.record_checkout_payment('cs_t2', 'pay_t2', 100000, 'Card', now()) <> 'needs_refund' THEN
    RAISE EXCEPTION 'FAILED: second payment was not flagged';
  END IF;
  IF public.record_checkout_payment('cs_t3', 'pay_t3', 100000, 'Card', now()) <> 'needs_refund' THEN
    RAISE EXCEPTION 'FAILED: taken dates were confirmed';
  END IF;
  SELECT * INTO v_row FROM public.reservations WHERE id = b;
  IF v_row.status <> 'pending' OR v_row.paid_at IS NULL THEN
    RAISE EXCEPTION 'FAILED: paid request lost its payment';
  END IF;

  PERFORM pg_temp.act_as(v_guest);
  PERFORM public.cancel_reservation(c);
  PERFORM pg_temp.act_as(NULL);
  IF public.record_checkout_payment('cs_t4', 'pay_t4', 100000, 'Card', now()) <> 'needs_refund'
     OR (SELECT status FROM public.reservations WHERE id = c) <> 'cancelled' THEN
    RAISE EXCEPTION 'FAILED: cancelled request revived';
  END IF;
  IF (SELECT paid_at FROM public.reservations WHERE id = c) IS NULL THEN
    RAISE EXCEPTION 'FAILED: late payment not recorded on the request';
  END IF;
  PERFORM pg_temp.act_as(v_admin);
  BEGIN
    PERFORM public.record_deposit(b, 'GCash', '1234567890123', NULL);
    RAISE EXCEPTION 'FAILED: online payment overwritten';
  EXCEPTION WHEN object_not_in_prerequisite_state THEN NULL;
  END;
  PERFORM pg_temp.act_as(NULL);

  -- Without the RPC, nobody unsigned can confirm.
  BEGIN
    UPDATE public.reservations
    SET status = 'confirmed', paid_at = now(), payment_reference = 'x',
        check_in = v_d + 20, check_out = v_d + 21
    WHERE id = b;
    RAISE EXCEPTION 'FAILED: confirmed without staff or payment RPC';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$run$;

-- Guests, admins and anon may not call the RPC or write checkouts.
SELECT pg_temp.act_as(guest) FROM fixture;
SET LOCAL ROLE authenticated;
DO $run$
BEGIN
  BEGIN
    PERFORM public.record_checkout_payment('cs_t2', 'p', 100000, 'Card', now());
    RAISE EXCEPTION 'FAILED: guest called the payment RPC';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  IF EXISTS (SELECT 1 FROM public.payment_checkouts) THEN
    RAISE EXCEPTION 'FAILED: guest reads checkouts';
  END IF;
END;
$run$;
RESET ROLE;

SELECT pg_temp.act_as(admin) FROM fixture;
SET LOCAL ROLE authenticated;
DO $run$
BEGIN
  BEGIN
    PERFORM public.record_checkout_payment('cs_t2', 'p', 100000, 'Card', now());
    RAISE EXCEPTION 'FAILED: admin called the payment RPC';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    UPDATE public.payment_checkouts SET outcome = 'confirmed';
    RAISE EXCEPTION 'FAILED: admin wrote a checkout';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$run$;
RESET ROLE;

SET LOCAL ROLE anon;
DO $run$
BEGIN
  BEGIN
    PERFORM public.record_checkout_payment('cs_t2', 'p', 100000, 'Card', now());
    RAISE EXCEPTION 'FAILED: anon called the payment RPC';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$run$;
RESET ROLE;

SELECT 'paymongo payment passed' AS result;

ROLLBACK;
