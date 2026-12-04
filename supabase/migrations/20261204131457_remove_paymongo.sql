-- Online payment was dropped (PayMongo closed sign-ups). Restores the previous
-- functions and removes the unused checkout table and its service-role RPC.

CREATE OR REPLACE FUNCTION public.guard_reservation_confirmation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_confirming_now boolean;
  v_payment_fields_changed boolean;
BEGIN
  IF NEW.status = 'confirmed'::public.reservation_status THEN
    IF TG_OP = 'INSERT' THEN
      v_confirming_now := true;
      v_payment_fields_changed := true;
    ELSE
      v_confirming_now := OLD.status IS DISTINCT FROM NEW.status;
      v_payment_fields_changed :=
        OLD.paid_at IS DISTINCT FROM NEW.paid_at
        OR OLD.payment_reference IS DISTINCT FROM NEW.payment_reference;
    END IF;

    IF NEW.source = 'staysync'::public.reservation_source
       AND (v_confirming_now OR v_payment_fields_changed)
       AND (NEW.paid_at IS NULL
            OR NULLIF(BTRIM(NEW.payment_reference), '') IS NULL) THEN
      RAISE EXCEPTION 'Paid date and payment reference are required for StaySync reservations'
        USING ERRCODE = '23514';
    END IF;

    IF TG_OP = 'UPDATE' THEN
      IF OLD.status = 'confirmed'::public.reservation_status THEN
        NEW.reviewed_by := OLD.reviewed_by;
        NEW.reviewed_at := OLD.reviewed_at;
      ELSE
        IF auth.uid() IS NULL THEN
          RAISE EXCEPTION 'An authenticated staff member must confirm the reservation'
            USING ERRCODE = '42501';
        END IF;
        NEW.reviewed_by := auth.uid();
        NEW.reviewed_at := now();
      END IF;
    ELSE
      IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'An authenticated staff member must confirm the reservation'
          USING ERRCODE = '42501';
      END IF;
      NEW.reviewed_by := auth.uid();
      NEW.reviewed_at := now();
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.expire_stale_requests()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_hours integer;
  v_count integer;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access is required to expire requests' USING ERRCODE = '42501';
  END IF;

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

CREATE OR REPLACE FUNCTION public.record_deposit(
  p_reservation_id uuid,
  p_method text,
  p_reference text,
  p_amount numeric DEFAULT NULL,
  p_paid_at timestamptz DEFAULT now()
)
RETURNS public.reservations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_reservation public.reservations%ROWTYPE;
BEGIN
  IF NOT public.is_staff() THEN
    RAISE EXCEPTION 'Staff access is required to record a deposit' USING ERRCODE = '42501';
  END IF;
  IF p_method NOT IN ('GCash', 'Bank transfer') THEN
    RAISE EXCEPTION 'Payment method must be GCash or Bank transfer' USING ERRCODE = '22023';
  END IF;
  IF NULLIF(BTRIM(p_reference), '') IS NULL THEN
    RAISE EXCEPTION 'A payment reference is required' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_reservation FROM public.reservations
  WHERE id = p_reservation_id FOR UPDATE;
  IF NOT FOUND OR v_reservation.status <> 'pending'::public.reservation_status
     OR v_reservation.source <> 'staysync'::public.reservation_source THEN
    RAISE EXCEPTION 'Only pending StaySync requests can have a deposit recorded' USING ERRCODE = '55000';
  END IF;
  IF p_amount IS NOT NULL AND p_amount <> v_reservation.deposit_amount THEN
    RAISE EXCEPTION 'The payment amount must match the configured deposit' USING ERRCODE = '23514';
  END IF;

  UPDATE public.reservations
  SET payment_method = p_method,
      payment_reference = BTRIM(p_reference),
      paid_at = COALESCE(p_paid_at, now())
  WHERE id = p_reservation_id
  RETURNING * INTO v_reservation;
  RETURN v_reservation;
END;
$function$;

DROP FUNCTION public.record_checkout_payment(text, text, integer, text, timestamptz);
DROP TABLE public.payment_checkouts;
