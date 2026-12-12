-- Check for migration taken_dates_do_not_queue. BEGIN ... ROLLBACK: nothing is
-- kept. A failed step raises an error; success returns one row,
-- 'taken dates check passed'. Needs an active guest, admin and unit.

BEGIN;

DO $run$
DECLARE
  t date := public.manila_today() + 200;
  v_guest uuid;
  v_admin uuid;
  v_unit uuid;
  v_first uuid := gen_random_uuid();
  v_later uuid := gen_random_uuid();
  v_airbnb uuid := gen_random_uuid();
BEGIN
  SELECT id INTO v_guest FROM public.profiles WHERE role = 'guest' AND is_active ORDER BY created_at LIMIT 1;
  SELECT id INTO v_admin FROM public.profiles WHERE role IN ('admin', 'super_admin') AND is_active LIMIT 1;
  SELECT id INTO v_unit FROM public.units WHERE is_active ORDER BY name DESC LIMIT 1;
  IF v_guest IS NULL OR v_admin IS NULL OR v_unit IS NULL THEN
    RAISE EXCEPTION 'Missing fixture: need a guest, an admin and an active unit';
  END IF;

  -- first: Dec 20-22 style. later: the day before it, overlapping by one night.
  INSERT INTO public.reservations (id, unit_id, guest_id, source, check_in, check_out, num_guests, status, deposit_amount, payment_reference, payment_method, paid_at)
  VALUES (v_first, v_unit, v_guest, 'staysync', t + 1, t + 3, 1, 'pending', 899, '1111111111111', 'GCash', now()),
         (v_later, v_unit, v_guest, 'staysync', t, t + 2, 1, 'pending', 899, '2222222222222', 'GCash', now());
  UPDATE public.reservations SET reference_submitted_at = now() - interval '1 hour' WHERE id = v_first;

  -- An Airbnb booking takes the second half of the first request only.
  INSERT INTO public.reservations (id, unit_id, source, check_in, check_out, num_guests, status, manual_guest_name)
  VALUES (v_airbnb, v_unit, 'airbnb', t + 2, t + 4, 1, 'pending', 'x');
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  UPDATE public.reservations SET status = 'confirmed' WHERE id = v_airbnb;

  -- Raises 'Another guest sent a payment reference first' without the migration.
  PERFORM public.confirm_reservation(v_later);
END;
$run$;

SELECT 'taken dates check passed' AS result;

ROLLBACK;
