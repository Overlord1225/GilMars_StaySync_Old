-- 1. Staff free text no longer goes into reservations.notes, which guests can read.
--    The rejection reason is written for the guest and has its own column; the
--    reschedule reason moves to reservation_staff_notes.
-- 2. Unpaid requests expire on a schedule, not only when staff open a page.

ALTER TABLE public.reservations
  ADD COLUMN rejection_reason text
  CONSTRAINT reservations_rejection_reason_length CHECK (char_length(rejection_reason) <= 500);

CREATE OR REPLACE FUNCTION public.reject_reservation(p_reservation_id uuid, p_note text DEFAULT NULL)
RETURNS public.reservations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_reservation public.reservations%ROWTYPE;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Staff access is required to reject a reservation' USING ERRCODE = '42501';
  END IF;
  UPDATE public.reservations
  SET status = 'rejected'::public.reservation_status,
      rejection_reason = NULLIF(BTRIM(p_note), ''),
      reviewed_by = auth.uid(),
      reviewed_at = now()
  WHERE id = p_reservation_id
    AND status = 'pending'::public.reservation_status
  RETURNING * INTO v_reservation;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Only pending reservations can be rejected' USING ERRCODE = '55000';
  END IF;
  RETURN v_reservation;
END;
$function$;

CREATE OR REPLACE FUNCTION public.reschedule_reservation(
  p_reservation_id uuid,
  p_new_check_in date,
  p_new_check_out date,
  p_new_unit_id uuid DEFAULT NULL,
  p_reason text DEFAULT NULL
)
RETURNS public.reservations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_reservation public.reservations%ROWTYPE;
  v_unit_id uuid;
  v_capacity integer;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Staff access is required to reschedule a reservation' USING ERRCODE = '42501';
  END IF;
  IF NULLIF(BTRIM(p_reason), '') IS NULL OR p_new_check_out <= p_new_check_in THEN
    RAISE EXCEPTION 'A reason and valid new dates are required' USING ERRCODE = '22023';
  END IF;
  IF p_new_check_in < (now() AT TIME ZONE 'Asia/Manila')::date THEN
    RAISE EXCEPTION 'New check-in cannot be in the past' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_reservation FROM public.reservations WHERE id = p_reservation_id FOR UPDATE;
  IF NOT FOUND OR v_reservation.status <> 'confirmed'::public.reservation_status THEN
    RAISE EXCEPTION 'Only confirmed reservations can be rescheduled' USING ERRCODE = '55000';
  END IF;
  v_unit_id := COALESCE(p_new_unit_id, v_reservation.unit_id);
  SELECT capacity INTO v_capacity FROM public.units WHERE id = v_unit_id AND is_active = true;
  IF v_capacity IS NULL OR v_reservation.num_guests > v_capacity THEN
    RAISE EXCEPTION 'The destination unit is unavailable or too small' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_unit_id::text, 0));

  UPDATE public.reservations
  SET unit_id = v_unit_id,
      check_in = p_new_check_in,
      check_out = p_new_check_out,
      rescheduled_at = now()
  WHERE id = p_reservation_id
  RETURNING * INTO v_reservation;

  INSERT INTO public.reservation_staff_notes (reservation_id, note)
  VALUES (p_reservation_id, LEFT('Emergency reschedule: ' || BTRIM(p_reason), 1000));

  RETURN v_reservation;
END;
$function$;

-- The work itself, with no caller check: only the database may run it.
CREATE FUNCTION public.expire_stale_requests_job()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_hours integer;
  v_count integer;
BEGIN
  SELECT pending_expiry_hours INTO v_hours FROM public.booking_rules WHERE id = true;
  IF v_hours IS NULL THEN
    RETURN 0;
  END IF;

  UPDATE public.reservations
  SET status = 'cancelled'::public.reservation_status,
      notes = CONCAT_WS(
        E'\n', notes,
        'Expired automatically: no payment reference within ' || v_hours || ' hours.'
      )
  WHERE status = 'pending'::public.reservation_status
    AND source = 'staysync'::public.reservation_source
    AND paid_at IS NULL
    AND NULLIF(BTRIM(payment_reference), '') IS NULL
    AND created_at < now() - make_interval(hours => v_hours);
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$function$;

REVOKE ALL ON FUNCTION public.expire_stale_requests_job() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.expire_stale_requests()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access is required to expire requests' USING ERRCODE = '42501';
  END IF;
  RETURN public.expire_stale_requests_job();
END;
$function$;

SELECT cron.schedule(
  'expire-stale-requests',
  '7 * * * *',
  $$SELECT public.expire_stale_requests_job()$$
);
