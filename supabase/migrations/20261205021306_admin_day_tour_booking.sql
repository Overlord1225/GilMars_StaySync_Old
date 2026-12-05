-- Staff can enter a day tour, not only an overnight booking. A day tour is the
-- one-night range [D, D+1), so the exclusion constraint and the turnover
-- trigger treat it like a guest-requested one.

DROP FUNCTION public.add_airbnb_booking(uuid, text, date, date, integer, text, timestamptz);

CREATE FUNCTION public.add_airbnb_booking(
  p_unit_id uuid,
  p_guest_name text,
  p_check_in date,
  p_check_out date,
  p_num_guests integer DEFAULT 1,
  p_notes text DEFAULT NULL,
  p_booked_at timestamptz DEFAULT now(),
  p_stay_type text DEFAULT 'overnight'
)
RETURNS public.reservations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_capacity integer;
  v_day_tour_price numeric;
  v_reservation public.reservations%ROWTYPE;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Staff access is required to add a booking' USING ERRCODE = '42501';
  END IF;
  IF NULLIF(BTRIM(p_guest_name), '') IS NULL OR p_check_out <= p_check_in THEN
    RAISE EXCEPTION 'Guest name and a valid date range are required' USING ERRCODE = '22023';
  END IF;
  IF p_stay_type IS NULL OR p_stay_type NOT IN ('overnight', 'day_tour') THEN
    RAISE EXCEPTION 'Stay type must be overnight or day_tour' USING ERRCODE = '22023';
  END IF;
  IF p_stay_type = 'day_tour' AND p_check_out <> p_check_in + 1 THEN
    RAISE EXCEPTION 'A day tour covers a single day' USING ERRCODE = '22023';
  END IF;
  SELECT capacity, day_tour_price INTO v_capacity, v_day_tour_price
  FROM public.units WHERE id = p_unit_id AND is_active = true;
  IF v_capacity IS NULL OR p_num_guests < 1 OR p_num_guests > v_capacity THEN
    RAISE EXCEPTION 'Choose an active unit and a guest count within its capacity' USING ERRCODE = '22023';
  END IF;
  IF p_stay_type = 'day_tour' AND v_day_tour_price IS NULL THEN
    RAISE EXCEPTION 'Day tours are not offered for this unit' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_unit_id::text, 0));
  INSERT INTO public.reservations (
    unit_id, guest_id, manual_guest_name, source, check_in, check_out,
    num_guests, status, notes, reviewed_by, reviewed_at, created_at, stay_type
  ) VALUES (
    p_unit_id, NULL, BTRIM(p_guest_name), 'airbnb'::public.reservation_source,
    p_check_in, p_check_out, p_num_guests, 'confirmed'::public.reservation_status,
    NULLIF(BTRIM(p_notes), ''), auth.uid(), now(), COALESCE(p_booked_at, now()),
    p_stay_type
  ) RETURNING * INTO v_reservation;
  RETURN v_reservation;
END;
$function$;

REVOKE ALL ON FUNCTION public.add_airbnb_booking(uuid, text, date, date, integer, text, timestamptz, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.add_airbnb_booking(uuid, text, date, date, integer, text, timestamptz, text)
  TO authenticated;
