-- Checks for migration store_quoted_total. BEGIN ... ROLLBACK: nothing is kept,
-- including the rate changes. A failed step raises "FAILED: ..."; success returns
-- one row, 'stored price checks passed'. Needs an active guest, admin and unit.

BEGIN;

DO $run$
DECLARE
  t date := public.manila_today() + 200;
  v_guest uuid;
  v_admin uuid;
  v_unit uuid;
  v_id uuid := gen_random_uuid();
  v_block uuid := gen_random_uuid();
  v_total numeric;
BEGIN
  SELECT id INTO v_guest FROM public.profiles WHERE role = 'guest' AND is_active ORDER BY created_at LIMIT 1;
  SELECT id INTO v_admin FROM public.profiles WHERE role IN ('admin', 'super_admin') AND is_active LIMIT 1;
  SELECT id INTO v_unit FROM public.units WHERE is_active ORDER BY name DESC LIMIT 1;
  IF v_guest IS NULL OR v_admin IS NULL OR v_unit IS NULL THEN
    RAISE EXCEPTION 'Missing fixture: need a guest, an admin and an active unit';
  END IF;

  UPDATE public.units SET price_per_night = 1000, day_tour_price = 700 WHERE id = v_unit;

  INSERT INTO public.reservations (id, unit_id, guest_id, source, check_in, check_out, num_guests, status, deposit_amount, payment_reference, payment_method, paid_at, quoted_total)
  VALUES (v_id, v_unit, v_guest, 'staysync', t, t + 2, 2, 'pending', 899, '1111111111111', 'GCash', now(), 1);
  SELECT quoted_total INTO v_total FROM public.reservations WHERE id = v_id;
  IF v_total IS DISTINCT FROM 2000 THEN
    RAISE EXCEPTION 'FAILED: insert stored % instead of 2000', v_total;
  END IF;

  INSERT INTO public.reservations (id, unit_id, source, check_in, check_out, num_guests, status, manual_guest_name)
  VALUES (v_block, v_unit, 'block', t + 20, t + 21, 1, 'pending', 'x');
  IF (SELECT quoted_total FROM public.reservations WHERE id = v_block) IS NOT NULL THEN
    RAISE EXCEPTION 'FAILED: a date block got a price';
  END IF;

  UPDATE public.units SET price_per_night = 1500 WHERE id = v_unit;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  PERFORM public.confirm_reservation(v_id);
  IF (public.confirmation_email_data(v_id) ->> 'total')::numeric IS DISTINCT FROM 2000 THEN
    RAISE EXCEPTION 'FAILED: a rate change altered an existing booking';
  END IF;

  PERFORM public.reschedule_reservation(v_id, t + 5, t + 8, NULL, 'price check');
  SELECT quoted_total INTO v_total FROM public.reservations WHERE id = v_id;
  IF v_total IS DISTINCT FROM 4500 THEN
    RAISE EXCEPTION 'FAILED: reschedule stored % instead of 4500', v_total;
  END IF;

  UPDATE public.reservations SET stay_type = 'day_tour', check_out = check_in + 1 WHERE id = v_id;
  SELECT quoted_total INTO v_total FROM public.reservations WHERE id = v_id;
  IF v_total IS DISTINCT FROM 700 THEN
    RAISE EXCEPTION 'FAILED: day tour stored % instead of 700', v_total;
  END IF;
END;
$run$;

SELECT 'stored price checks passed' AS result;

ROLLBACK;
