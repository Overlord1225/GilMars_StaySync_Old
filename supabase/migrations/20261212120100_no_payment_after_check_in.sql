-- A request whose check-in date has passed can no longer be confirmed, so it must
-- not accept a down payment reference either.

CREATE OR REPLACE FUNCTION public.submit_deposit_reference(
  p_reservation_id uuid,
  p_method text,
  p_reference text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_guest_id uuid := auth.uid();
  v_reference text := UPPER(REGEXP_REPLACE(COALESCE(p_reference, ''), '[[:space:]-]', '', 'g'));
BEGIN
  IF v_guest_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = v_guest_id AND role = 'guest'::public.user_role AND is_active = true
  ) THEN
    RAISE EXCEPTION 'An active guest account is required' USING ERRCODE = '42501';
  END IF;
  IF p_method IS NULL OR p_method NOT IN ('GCash', 'Bank transfer') THEN
    RAISE EXCEPTION 'Choose a payment method and enter the payment reference' USING ERRCODE = '22023';
  END IF;
  IF (p_method = 'GCash' AND v_reference !~ '^[0-9]{13}$')
     OR (p_method = 'Bank transfer' AND v_reference !~ '^[A-Z0-9]{6,30}$') THEN
    RAISE EXCEPTION 'The payment reference is not in the expected format' USING ERRCODE = '22023';
  END IF;
  -- confirm_reservation refuses a passed check-in, so do not collect money for one.
  IF EXISTS (
    SELECT 1 FROM public.reservations
    WHERE id = p_reservation_id
      AND guest_id = v_guest_id
      AND check_in < public.manila_today()
  ) THEN
    RAISE EXCEPTION 'The check-in date has passed, so do not send a payment' USING ERRCODE = '22023';
  END IF;
  UPDATE public.reservations
  SET payment_method = p_method, payment_reference = v_reference
  WHERE id = p_reservation_id
    AND guest_id = v_guest_id
    AND source = 'staysync'::public.reservation_source
    AND status = 'pending'::public.reservation_status
    AND paid_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Only your pending, unverified StaySync request can receive a payment reference' USING ERRCODE = '42501';
  END IF;
END;
$function$;

