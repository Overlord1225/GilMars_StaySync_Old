-- Day tour vs check-out date. Runs inside BEGIN ... ROLLBACK; run the whole file.
-- Success returns one row, 'day tour turnover passed'.
-- Needs an active admin or super admin and an active unit with day tours.

BEGIN;

DO $run$
DECLARE
  v_admin uuid;
  v_unit uuid;
  v_d date;
BEGIN
  SELECT id INTO v_admin FROM public.profiles WHERE role IN ('admin', 'super_admin') AND is_active LIMIT 1;
  SELECT id INTO v_unit FROM public.units WHERE is_active AND day_tour_price IS NOT NULL ORDER BY name LIMIT 1;
  IF v_admin IS NULL OR v_unit IS NULL THEN
    RAISE EXCEPTION 'Missing fixture: need an admin and a unit with day tours';
  END IF;
  SELECT (now() AT TIME ZONE 'Asia/Manila')::date + LEAST(max_advance_days - 30, 300)
  INTO v_d FROM public.booking_rules WHERE id = true;
  PERFORM set_config('request.jwt.claims',
    json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);

  -- Overnight D..D+2 confirmed, then a day tour on D+2 is refused.
  PERFORM public.add_airbnb_booking(v_unit, 'turnover A', v_d, v_d + 2);
  IF public.check_availability(v_unit, v_d + 2, v_d + 3, 'day_tour') THEN
    RAISE EXCEPTION 'FAILED: day tour offered on a check-out date';
  END IF;
  BEGIN
    INSERT INTO public.reservations (unit_id, manual_guest_name, source, check_in, check_out, num_guests, status, stay_type)
    VALUES (v_unit, 'turnover B', 'airbnb', v_d + 2, v_d + 3, 1, 'confirmed', 'day_tour');
    RAISE EXCEPTION 'FAILED: day tour confirmed on a check-out date';
  EXCEPTION WHEN exclusion_violation THEN NULL;
  END;
  -- Overnight back-to-back stays stay allowed.
  PERFORM public.add_airbnb_booking(v_unit, 'turnover C', v_d + 2, v_d + 3);

  -- Day tour first, then an overnight stay ending on that date is refused.
  INSERT INTO public.reservations (unit_id, manual_guest_name, source, check_in, check_out, num_guests, status, stay_type)
  VALUES (v_unit, 'turnover D', 'airbnb', v_d + 10, v_d + 11, 1, 'confirmed', 'day_tour');
  -- Day tours on neighbouring dates are fine.
  INSERT INTO public.reservations (unit_id, manual_guest_name, source, check_in, check_out, num_guests, status, stay_type)
  VALUES (v_unit, 'turnover F', 'airbnb', v_d + 11, v_d + 12, 1, 'confirmed', 'day_tour');
  IF NOT public.check_availability(v_unit, v_d + 12, v_d + 13, 'day_tour') THEN
    RAISE EXCEPTION 'FAILED: back-to-back day tour refused';
  END IF;
  IF public.check_availability(v_unit, v_d + 9, v_d + 10) THEN
    RAISE EXCEPTION 'FAILED: overnight offered ending on a day tour date';
  END IF;
  BEGIN
    PERFORM public.add_airbnb_booking(v_unit, 'turnover E', v_d + 9, v_d + 10);
    RAISE EXCEPTION 'FAILED: overnight confirmed ending on a day tour date';
  EXCEPTION WHEN exclusion_violation THEN NULL;
  END;
END;
$run$;

SELECT 'day tour turnover passed' AS result;

ROLLBACK;
