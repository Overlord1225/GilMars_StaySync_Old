-- Harden the reservation flow: no early completion, no confirming past or inactive
-- stays, competing unpaid requests are closed, no duplicate pending requests.

CREATE OR REPLACE FUNCTION public.staff_update_reservation_status(
  p_reservation_id uuid,
  p_status public.reservation_status
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Staff access is required to update a reservation' USING ERRCODE = '42501';
  END IF;
  IF p_status NOT IN ('cancelled'::public.reservation_status, 'completed'::public.reservation_status) THEN
    RAISE EXCEPTION 'Staff may use this action only to cancel or complete a reservation' USING ERRCODE = '22023';
  END IF;
  -- Completing frees the dates, so it must wait until the stay is over.
  IF p_status = 'completed'::public.reservation_status AND EXISTS (
    SELECT 1 FROM public.reservations AS r
    WHERE r.id = p_reservation_id
      AND r.status = 'confirmed'::public.reservation_status
      AND CASE WHEN r.stay_type = 'day_tour' THEN r.check_in ELSE r.check_out END > public.manila_today()
  ) THEN
    RAISE EXCEPTION 'The stay is not over yet' USING ERRCODE = '55000';
  END IF;
  UPDATE public.reservations SET status = p_status
  WHERE id = p_reservation_id AND status = 'confirmed'::public.reservation_status;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Only confirmed reservations can be cancelled or completed' USING ERRCODE = '55000';
  END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.confirm_reservation(p_reservation_id uuid)
RETURNS public.reservations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_reservation public.reservations%ROWTYPE;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Staff access is required to confirm a reservation'
      USING ERRCODE = '42501';
  END IF;

  SELECT r.* INTO v_reservation
  FROM public.reservations AS r
  WHERE r.id = p_reservation_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Reservation not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_reservation.status <> 'pending'::public.reservation_status THEN
    RAISE EXCEPTION 'Only pending reservations can be confirmed'
      USING ERRCODE = '55000';
  END IF;

  IF v_reservation.check_in < public.manila_today() THEN
    RAISE EXCEPTION 'The check-in date has passed' USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.units AS u WHERE u.id = v_reservation.unit_id AND u.is_active
  ) THEN
    RAISE EXCEPTION 'Unit is unavailable' USING ERRCODE = '22023';
  END IF;

  IF v_reservation.source = 'staysync'::public.reservation_source
     AND (v_reservation.paid_at IS NULL
          OR NULLIF(BTRIM(v_reservation.payment_reference), '') IS NULL) THEN
    RAISE EXCEPTION 'Paid date and payment reference are required for StaySync reservations'
      USING ERRCODE = '23514';
  END IF;

  -- Serialize confirmations per unit so the overlap check remains safe even
  -- before the exclusion-constraint migration has been applied.
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_reservation.unit_id::text, 0)
  );

  IF EXISTS (
    SELECT 1
    FROM public.reservations AS r
    WHERE r.unit_id = v_reservation.unit_id
      AND r.id <> v_reservation.id
      AND r.status = 'confirmed'::public.reservation_status
      AND daterange(r.check_in, r.check_out, '[)')
          && daterange(v_reservation.check_in, v_reservation.check_out, '[)')
  ) THEN
    RAISE EXCEPTION 'The reservation dates overlap an existing confirmed reservation'
      USING ERRCODE = '23P01';
  END IF;

  UPDATE public.reservations
  SET status = 'confirmed'::public.reservation_status,
      reviewed_by = auth.uid(),
      reviewed_at = now()
  WHERE id = v_reservation.id
  RETURNING * INTO v_reservation;

  RETURN v_reservation;
END;
$function$;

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

  -- One open request per guest for the same dates. The lock stops a double submit.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_guest_id::text, 1));
  IF EXISTS (
    SELECT 1 FROM public.reservations AS r
    WHERE r.guest_id = v_guest_id
      AND r.unit_id = p_unit_id
      AND r.status = 'pending'::public.reservation_status
      AND r.check_in < p_check_out
      AND r.check_out > p_check_in
  ) THEN
    RAISE EXCEPTION 'You already have a pending request for these dates'
      USING ERRCODE = '23505';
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

-- When a row starts holding dates (or its dates move), close the unpaid requests it
-- beats. Requests with a reference stay pending so staff can refund them.
CREATE FUNCTION public.reject_beaten_requests()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  UPDATE public.reservations AS p
  SET status = 'rejected'::public.reservation_status,
      rejection_reason = 'These dates are no longer available.',
      reviewed_by = auth.uid(),
      reviewed_at = now()
  WHERE p.unit_id = NEW.unit_id
    AND p.id <> NEW.id
    AND p.status = 'pending'::public.reservation_status
    AND p.source = 'staysync'::public.reservation_source
    AND p.paid_at IS NULL
    AND NULLIF(BTRIM(p.payment_reference), '') IS NULL
    -- Same rule as the overlap guards, including day tour turnover.
    AND (
      (p.check_in < NEW.check_out AND p.check_out > NEW.check_in)
      OR (NEW.source <> 'block'::public.reservation_source AND (
        (p.stay_type = 'day_tour' AND NEW.stay_type <> 'day_tour' AND NEW.check_out = p.check_in)
        OR (NEW.stay_type = 'day_tour' AND p.stay_type <> 'day_tour' AND p.check_out = NEW.check_in)
      ))
    );
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.reject_beaten_requests() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER reservations_reject_beaten_requests
  AFTER INSERT OR UPDATE OF status, unit_id, check_in, check_out, stay_type ON public.reservations
  FOR EACH ROW
  WHEN (NEW.status = 'confirmed'::public.reservation_status)
  EXECUTE FUNCTION public.reject_beaten_requests();
