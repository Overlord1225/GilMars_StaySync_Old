-- Guests now pay online, so they no longer type a payment reference.
-- Apply only after the new frontend is live: the old one calls this function.
DROP FUNCTION public.submit_deposit_reference(uuid, text, text);

CREATE OR REPLACE FUNCTION public.guard_reservation_guest_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    IF (to_jsonb(NEW) - 'status' - 'updated_at') IS DISTINCT FROM
       (to_jsonb(OLD) - 'status' - 'updated_at') THEN
      RAISE EXCEPTION 'Guests can only cancel a reservation';
    END IF;

    IF NEW.status IS DISTINCT FROM OLD.status
       AND NEW.status <> 'cancelled'::public.reservation_status THEN
      RAISE EXCEPTION 'Guests can only set status to cancelled';
    END IF;
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.guard_reservation_guest_update() FROM PUBLIC, anon, authenticated;
