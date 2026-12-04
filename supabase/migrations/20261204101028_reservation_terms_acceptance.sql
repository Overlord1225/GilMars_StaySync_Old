-- Guests accept the booking agreement and privacy policy when they send a request.
-- The RPC records when and which version. NULL for staff-entered and older rows.
-- Same body as 20261116053512 plus the acceptance check and the two columns.
ALTER TABLE public.reservations
  ADD COLUMN terms_accepted_at timestamptz,
  ADD COLUMN terms_version text;

DROP FUNCTION public.create_reservation_request(uuid, date, date, integer, text, text);

CREATE FUNCTION public.create_reservation_request(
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

  IF NOT public.check_availability(p_unit_id, p_check_in, p_check_out) THEN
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

REVOKE ALL ON FUNCTION public.create_reservation_request(uuid, date, date, integer, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_reservation_request(uuid, date, date, integer, text, text, text) TO authenticated;
