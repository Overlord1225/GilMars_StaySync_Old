-- Staff follow the same minimum advance rule as guests: no same-day dates.
-- The staff calendar already hides them; this makes the database the guard.
-- Earliest check-in = today (Asia/Manila) + GREATEST(min_advance_days, 1).
-- Signatures are unchanged, so existing grants stay.

CREATE OR REPLACE FUNCTION public.add_airbnb_booking(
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
  v_min_advance_days integer;
  v_earliest date;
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

  SELECT min_advance_days INTO v_min_advance_days FROM public.booking_rules WHERE id = true;
  v_earliest := (now() AT TIME ZONE 'Asia/Manila')::date + GREATEST(COALESCE(v_min_advance_days, 1), 1);
  IF p_check_in < v_earliest THEN
    RAISE EXCEPTION 'Check-in must be on or after % (no same-day bookings)', v_earliest USING ERRCODE = '22023';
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

CREATE OR REPLACE FUNCTION public.add_date_block(
  p_unit_id uuid,
  p_reason text,
  p_start date,
  p_end date
)
RETURNS public.reservations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_min_advance_days integer;
  v_earliest date;
  v_reservation public.reservations%ROWTYPE;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access is required to block dates' USING ERRCODE = '42501';
  END IF;
  IF NULLIF(BTRIM(p_reason), '') IS NULL OR p_end <= p_start THEN
    RAISE EXCEPTION 'A reason and a valid date range are required' USING ERRCODE = '22023';
  END IF;

  SELECT min_advance_days INTO v_min_advance_days FROM public.booking_rules WHERE id = true;
  v_earliest := (now() AT TIME ZONE 'Asia/Manila')::date + GREATEST(COALESCE(v_min_advance_days, 1), 1);
  IF p_start < v_earliest THEN
    RAISE EXCEPTION 'Blocked dates must start on or after % (no same-day blocks)', v_earliest USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.units WHERE id = p_unit_id AND is_active = true) THEN
    RAISE EXCEPTION 'Choose an active unit' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_unit_id::text, 0));
  INSERT INTO public.reservations (
    unit_id, guest_id, manual_guest_name, source, check_in, check_out,
    num_guests, status, reviewed_by, reviewed_at
  ) VALUES (
    p_unit_id, NULL, BTRIM(p_reason), 'block'::public.reservation_source,
    p_start, p_end, 1, 'confirmed'::public.reservation_status, auth.uid(), now()
  ) RETURNING * INTO v_reservation;
  RETURN v_reservation;
END;
$function$;
