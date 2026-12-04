-- A confirmed day tour (8 AM to 5 PM) cannot share a date with another stay's
-- check-out (12 NN), in either order. Blocks have no one checking out.
-- Keep aligned with rangeUnavailable in src/lib/dates.ts.

DROP FUNCTION public.check_availability(uuid, date, date);
DROP FUNCTION public.get_booked_ranges(uuid, date, date);

CREATE FUNCTION public.get_booked_ranges(p_unit_id uuid, p_from date, p_to date)
RETURNS TABLE (check_in date, check_out date, stay_type text, source public.reservation_source)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  SELECT r.check_in, r.check_out, r.stay_type, r.source
  FROM public.reservations AS r
  WHERE p_from < p_to
    AND r.unit_id = p_unit_id
    AND r.status = 'confirmed'::public.reservation_status
    AND r.check_in < p_to
    AND r.check_out > p_from;
$function$;

CREATE FUNCTION public.check_availability(
  p_unit_id uuid,
  p_check_in date,
  p_check_out date,
  p_stay_type text DEFAULT 'overnight'
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  SELECT p_check_in < p_check_out
    AND EXISTS (
      SELECT 1 FROM public.units AS u
      WHERE u.id = p_unit_id AND u.is_active = true
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.reservations AS r
      WHERE r.unit_id = p_unit_id
        AND r.status = 'confirmed'::public.reservation_status
        AND (
          (r.check_in < p_check_out AND r.check_out > p_check_in)
          OR (r.source <> 'block'::public.reservation_source AND (
            (p_stay_type = 'day_tour' AND r.stay_type <> 'day_tour' AND r.check_out = p_check_in)
            OR (p_stay_type <> 'day_tour' AND r.stay_type = 'day_tour' AND r.check_in = p_check_out)
          ))
        )
    );
$function$;

REVOKE ALL ON FUNCTION public.get_booked_ranges(uuid, date, date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.check_availability(uuid, date, date, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_booked_ranges(uuid, date, date) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_availability(uuid, date, date, text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.create_reservation_request(
  p_unit_id uuid,
  p_check_in date,
  p_check_out date,
  p_num_guests integer,
  p_notes text DEFAULT NULL,
  p_stay_type text DEFAULT 'overnight',
  p_terms_version text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_guest_id uuid := auth.uid();
  v_capacity integer;
  v_day_tour_price numeric;
  v_min_advance_days integer;
  v_max_stay_nights integer;
  v_max_advance_days integer;
  v_deposit_amount numeric;
  v_today date := (now() AT TIME ZONE 'Asia/Manila')::date;
  v_earliest_check_in date;
  v_reservation_id uuid;
BEGIN
  IF v_guest_id IS NULL THEN
    RAISE EXCEPTION 'Sign in is required to request a reservation'
      USING ERRCODE = '28000';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles AS p
    WHERE p.id = v_guest_id
      AND p.role = 'guest'::public.user_role
      AND p.is_active = true
  ) THEN
    RAISE EXCEPTION 'An active guest account is required to request a reservation'
      USING ERRCODE = '42501';
  END IF;

  IF NULLIF(BTRIM(p_terms_version), '') IS NULL OR LENGTH(p_terms_version) > 20 THEN
    RAISE EXCEPTION 'The booking agreement and privacy policy must be accepted'
      USING ERRCODE = '22023';
  END IF;

  IF p_stay_type IS NULL OR p_stay_type NOT IN ('overnight', 'day_tour') THEN
    RAISE EXCEPTION 'Stay type must be overnight or day_tour'
      USING ERRCODE = '22023';
  END IF;

  IF p_check_out <= p_check_in THEN
    RAISE EXCEPTION 'Check-out must be after check-in'
      USING ERRCODE = '22007';
  END IF;

  IF p_stay_type = 'day_tour' AND p_check_out <> p_check_in + 1 THEN
    RAISE EXCEPTION 'A day tour covers a single day'
      USING ERRCODE = '22023';
  END IF;

  IF p_num_guests IS NULL OR p_num_guests <= 0 THEN
    RAISE EXCEPTION 'Number of guests must be greater than zero'
      USING ERRCODE = '22023';
  END IF;

  SELECT u.capacity, u.day_tour_price INTO v_capacity, v_day_tour_price
  FROM public.units AS u
  WHERE u.id = p_unit_id AND u.is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Unit is unavailable'
      USING ERRCODE = '22023';
  END IF;

  IF p_stay_type = 'day_tour' AND v_day_tour_price IS NULL THEN
    RAISE EXCEPTION 'Day tours are not offered for this unit'
      USING ERRCODE = '22023';
  END IF;

  IF p_num_guests > v_capacity THEN
    RAISE EXCEPTION 'Number of guests exceeds unit capacity'
      USING ERRCODE = '22023';
  END IF;

  SELECT br.min_advance_days, br.deposit_amount, br.max_stay_nights, br.max_advance_days
  INTO v_min_advance_days, v_deposit_amount, v_max_stay_nights, v_max_advance_days
  FROM public.booking_rules AS br
  ORDER BY br.id
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Booking rules are not configured'
      USING ERRCODE = '55000';
  END IF;

  v_earliest_check_in := v_today + GREATEST(v_min_advance_days, 1);

  IF p_check_in < v_earliest_check_in THEN
    RAISE EXCEPTION 'Check-in does not meet the minimum advance booking rule'
      USING ERRCODE = '22023';
  END IF;

  IF p_check_in > v_today + v_max_advance_days THEN
    RAISE EXCEPTION 'Check-in is beyond the maximum booking window'
      USING ERRCODE = '22023';
  END IF;

  IF (p_check_out - p_check_in) > v_max_stay_nights THEN
    RAISE EXCEPTION 'The stay is longer than the maximum number of nights'
      USING ERRCODE = '22023';
  END IF;

  IF NOT public.check_availability(p_unit_id, p_check_in, p_check_out, p_stay_type) THEN
    RAISE EXCEPTION 'The requested dates are unavailable'
      USING ERRCODE = '23P01';
  END IF;

  INSERT INTO public.reservations (
    unit_id,
    guest_id,
    source,
    check_in,
    check_out,
    num_guests,
    status,
    notes,
    deposit_amount,
    stay_type,
    terms_accepted_at,
    terms_version
  )
  VALUES (
    p_unit_id,
    v_guest_id,
    'staysync'::public.reservation_source,
    p_check_in,
    p_check_out,
    p_num_guests,
    'pending'::public.reservation_status,
    NULLIF(BTRIM(p_notes), ''),
    v_deposit_amount,
    p_stay_type,
    now(),
    BTRIM(p_terms_version)
  )
  RETURNING id INTO v_reservation_id;

  RETURN v_reservation_id;
END;
$function$;

CREATE FUNCTION public.guard_day_tour_turnover()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF NEW.status <> 'confirmed'::public.reservation_status
     OR NEW.source = 'block'::public.reservation_source THEN
    RETURN NEW;
  END IF;
  -- Only when the row starts to hold dates, or its dates move.
  IF TG_OP = 'UPDATE' THEN
    IF OLD.status = NEW.status AND OLD.unit_id = NEW.unit_id
       AND OLD.check_in = NEW.check_in AND OLD.check_out = NEW.check_out
       AND OLD.stay_type = NEW.stay_type THEN
      RETURN NEW;
    END IF;
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(NEW.unit_id::text, 0));
  IF EXISTS (
    SELECT 1 FROM public.reservations AS r
    WHERE r.unit_id = NEW.unit_id
      AND r.id <> NEW.id
      AND r.status = 'confirmed'::public.reservation_status
      AND r.source <> 'block'::public.reservation_source
      AND ((NEW.stay_type = 'day_tour' AND r.stay_type <> 'day_tour' AND r.check_out = NEW.check_in)
        OR (r.stay_type = 'day_tour' AND NEW.stay_type <> 'day_tour' AND NEW.check_out = r.check_in))
  ) THEN
    RAISE EXCEPTION 'The reservation dates overlap an existing confirmed reservation'
      USING ERRCODE = '23P01';
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.guard_day_tour_turnover() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER reservations_day_tour_turnover
  BEFORE INSERT OR UPDATE ON public.reservations
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_day_tour_turnover();
