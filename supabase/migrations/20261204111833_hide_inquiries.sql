-- Admins "delete" an inquiry by hiding it. The row stays for the accuracy data.
ALTER TABLE public.inquiries
  ADD COLUMN deleted_at timestamptz;

-- Same guard as 0003, plus: deleted_at changes only inside hide_inquiry().
CREATE OR REPLACE FUNCTION public.guard_staff_inquiry_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF NOT public.is_staff() THEN
    RAISE EXCEPTION 'Staff access is required to update an inquiry'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.deleted_at IS DISTINCT FROM OLD.deleted_at
     AND current_setting('app.hide_inquiry', true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'Delete an inquiry with hide_inquiry'
      USING ERRCODE = '42501';
  END IF;

  IF (TO_JSONB(NEW) - ARRAY[
        'category', 'status', 'category_source', 'corrected_by',
        'corrected_at', 'updated_at', 'deleted_at'
      ]::text[])
     IS DISTINCT FROM
     (TO_JSONB(OLD) - ARRAY[
        'category', 'status', 'category_source', 'corrected_by',
        'corrected_at', 'updated_at', 'deleted_at'
      ]::text[]) THEN
    RAISE EXCEPTION 'Staff may only update inquiry category and status'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.category IS DISTINCT FROM OLD.category THEN
    NEW.category_source := 'admin'::public.category_source;
    NEW.corrected_by := auth.uid();
    NEW.corrected_at := now();
  ELSIF NEW.category_source IS DISTINCT FROM OLD.category_source
     OR NEW.corrected_by IS DISTINCT FROM OLD.corrected_by
     OR NEW.corrected_at IS DISTINCT FROM OLD.corrected_at THEN
    RAISE EXCEPTION 'Inquiry correction metadata can only change with category'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$function$;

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

  PERFORM set_config('app.hide_inquiry', 'on', true);
  UPDATE public.inquiries SET deleted_at = now()
  WHERE id = p_inquiry_id AND deleted_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Inquiry not found' USING ERRCODE = 'P0002';
  END IF;
  PERFORM set_config('app.hide_inquiry', '', true);

  PERFORM public.log_staff_action('inquiry_deleted', 'inquiries', p_inquiry_id, NULL);
END;
$function$;

REVOKE ALL ON FUNCTION public.hide_inquiry(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hide_inquiry(uuid) TO authenticated;

-- Guests lose sight of hidden rows (and, through RLS, their replies).
ALTER POLICY inquiries_select_owner_or_staff ON public.inquiries
  USING ((guest_id = (SELECT auth.uid()) AND deleted_at IS NULL) OR public.is_staff());
