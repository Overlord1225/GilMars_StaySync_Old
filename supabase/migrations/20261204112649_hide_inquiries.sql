-- Admins "delete" an inquiry by hiding it. The row stays for the accuracy data.
ALTER TABLE public.inquiries
  ADD COLUMN deleted_at timestamptz;

-- guard_staff_inquiry_update (latest: 20261112034339) is left unchanged. It already
-- rejects a direct change to deleted_at, and skips the owner role that hide_inquiry
-- and the nightly purge run as.

-- A new inquiry can never arrive already hidden.
CREATE FUNCTION public.clear_inquiry_deleted_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $function$
BEGIN
  NEW.deleted_at := NULL;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.clear_inquiry_deleted_at() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER inquiries_clear_deleted_at
  BEFORE INSERT ON public.inquiries
  FOR EACH ROW
  EXECUTE FUNCTION public.clear_inquiry_deleted_at();

CREATE FUNCTION public.hide_inquiry(p_inquiry_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access is required to delete an inquiry'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.inquiries SET deleted_at = now()
  WHERE id = p_inquiry_id AND deleted_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Inquiry not found' USING ERRCODE = 'P0002';
  END IF;

  PERFORM public.log_staff_action('inquiry_deleted', 'inquiries', p_inquiry_id, NULL);
END;
$function$;

REVOKE ALL ON FUNCTION public.hide_inquiry(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hide_inquiry(uuid) TO authenticated;

-- Guests lose sight of hidden rows (and, through RLS, their replies).
ALTER POLICY inquiries_select_owner_or_staff ON public.inquiries
  USING ((guest_id = (SELECT auth.uid()) AND deleted_at IS NULL) OR public.is_staff());
