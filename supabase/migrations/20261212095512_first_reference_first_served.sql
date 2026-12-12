-- First paid, first served: remember when the payment reference first arrived, and
-- refuse to confirm a request while an earlier one for the same dates is still open.

ALTER TABLE public.reservations ADD COLUMN reference_submitted_at timestamptz;

-- Best available time for requests that already have a reference.
ALTER TABLE public.reservations DISABLE TRIGGER USER;
UPDATE public.reservations
SET reference_submitted_at = COALESCE(updated_at, created_at, now())
WHERE NULLIF(BTRIM(payment_reference), '') IS NOT NULL;
ALTER TABLE public.reservations ENABLE TRIGGER USER;

-- A corrected reference keeps the guest's place; a cleared one loses it.
CREATE FUNCTION public.stamp_reference_submitted()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF NULLIF(BTRIM(NEW.payment_reference), '') IS NULL THEN
    NEW.reference_submitted_at := NULL;
  ELSIF NEW.reference_submitted_at IS NULL THEN
    NEW.reference_submitted_at := now();
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.stamp_reference_submitted() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER reservations_stamp_reference
  BEFORE INSERT OR UPDATE OF payment_reference ON public.reservations
  FOR EACH ROW
  EXECUTE FUNCTION public.stamp_reference_submitted();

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

  -- First reference sent, first served. Staff reject the earlier request to go past it.
  IF v_reservation.source = 'staysync'::public.reservation_source AND EXISTS (
    SELECT 1 FROM public.reservations AS p
    WHERE p.unit_id = v_reservation.unit_id
      AND p.id <> v_reservation.id
      AND p.status = 'pending'::public.reservation_status
      AND p.source = 'staysync'::public.reservation_source
      AND p.reference_submitted_at < v_reservation.reference_submitted_at
      -- A request that can no longer be confirmed must not block others.
      AND p.check_in >= public.manila_today()
      AND (
        (p.check_in < v_reservation.check_out AND p.check_out > v_reservation.check_in)
        OR (p.stay_type = 'day_tour' AND v_reservation.stay_type <> 'day_tour' AND v_reservation.check_out = p.check_in)
        OR (v_reservation.stay_type = 'day_tour' AND p.stay_type <> 'day_tour' AND p.check_out = v_reservation.check_in)
      )
  ) THEN
    RAISE EXCEPTION 'Another guest sent a payment reference first' USING ERRCODE = '55000';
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
