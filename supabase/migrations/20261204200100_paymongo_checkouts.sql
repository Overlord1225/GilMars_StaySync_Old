-- PayMongo checkout sessions and the one function that turns a verified payment
-- into a confirmed reservation.

CREATE TABLE public.payment_checkouts (
  session_id text PRIMARY KEY,
  reservation_id uuid NOT NULL REFERENCES public.reservations (id) ON DELETE RESTRICT,
  amount_centavos integer NOT NULL CHECK (amount_centavos > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  payment_id text UNIQUE,
  method text,
  paid_at timestamptz,
  outcome text CHECK (outcome IN ('confirmed', 'needs_refund'))
);
CREATE INDEX payment_checkouts_reservation_id_idx ON public.payment_checkouts (reservation_id);

ALTER TABLE public.payment_checkouts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.payment_checkouts FROM anon, authenticated;
GRANT SELECT ON public.payment_checkouts TO authenticated;
CREATE POLICY payment_checkouts_select_admin
  ON public.payment_checkouts FOR SELECT TO authenticated
  USING (public.is_admin());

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
        -- record_checkout_payment (service role only) is the one exception.
        IF auth.uid() IS NULL AND NOT (
          current_setting('app.paymongo_confirm', true) IS NOT DISTINCT FROM 'on'
          AND current_user = 'postgres'
        ) THEN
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

CREATE FUNCTION public.record_checkout_payment(
  p_session_id text,
  p_payment_id text,
  p_amount_centavos integer,
  p_method text,
  p_paid_at timestamptz
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_checkout public.payment_checkouts%ROWTYPE;
  v_reservation public.reservations%ROWTYPE;
  v_outcome text := 'needs_refund';
BEGIN
  SELECT * INTO v_checkout FROM public.payment_checkouts
  WHERE session_id = p_session_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Unknown checkout session' USING ERRCODE = 'P0002';
  END IF;
  IF v_checkout.paid_at IS NOT NULL THEN
    RETURN 'duplicate';
  END IF;
  IF p_amount_centavos IS DISTINCT FROM v_checkout.amount_centavos THEN
    RAISE EXCEPTION 'The payment amount does not match the checkout' USING ERRCODE = '22023';
  END IF;
  IF p_method IS NULL OR p_method NOT IN ('GCash', 'Card') OR NULLIF(BTRIM(p_payment_id), '') IS NULL THEN
    RAISE EXCEPTION 'A payment method and payment id are required' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_reservation FROM public.reservations
  WHERE id = v_checkout.reservation_id FOR UPDATE;

  IF v_reservation.status = 'pending'::public.reservation_status
     AND v_reservation.paid_at IS NULL THEN
    PERFORM pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended(v_reservation.unit_id::text, 0));
    BEGIN
      PERFORM set_config('app.paymongo_confirm', 'on', true);
      UPDATE public.reservations
      SET status = 'confirmed'::public.reservation_status,
          payment_method = p_method,
          payment_reference = p_payment_id,
          paid_at = COALESCE(p_paid_at, now()),
          reviewed_at = now()
      WHERE id = v_reservation.id;
      v_outcome := 'confirmed';
    EXCEPTION WHEN exclusion_violation THEN
      -- Dates were taken. Keep the payment on the request so it does not expire.
      UPDATE public.reservations
      SET payment_method = p_method,
          payment_reference = p_payment_id,
          paid_at = COALESCE(p_paid_at, now())
      WHERE id = v_reservation.id;
    END;
    PERFORM set_config('app.paymongo_confirm', '', true);
  ELSIF v_reservation.status IN ('cancelled'::public.reservation_status, 'rejected'::public.reservation_status)
        AND v_reservation.paid_at IS NULL THEN
    -- Closed before the money arrived: record it so the guest sees it too.
    UPDATE public.reservations
    SET payment_method = p_method,
        payment_reference = p_payment_id,
        paid_at = COALESCE(p_paid_at, now())
    WHERE id = v_reservation.id;
  END IF;

  UPDATE public.payment_checkouts
  SET payment_id = p_payment_id,
      method = p_method,
      paid_at = COALESCE(p_paid_at, now()),
      outcome = v_outcome
  WHERE session_id = p_session_id;
  RETURN v_outcome;
END;
$function$;

REVOKE ALL ON FUNCTION public.record_checkout_payment(text, text, integer, text, timestamptz)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_checkout_payment(text, text, integer, text, timestamptz)
  TO service_role;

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
    AND created_at < now() - make_interval(hours => v_hours)
    -- Someone may be on the payment page right now.
    AND NOT EXISTS (
      SELECT 1 FROM public.payment_checkouts AS c
      WHERE c.reservation_id = reservations.id
        AND c.created_at > now() - interval '1 hour'
    );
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
  IF v_reservation.payment_reference LIKE 'pay\_%' AND v_reservation.paid_at IS NOT NULL THEN
    RAISE EXCEPTION 'This request already has an online payment' USING ERRCODE = '55000';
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
