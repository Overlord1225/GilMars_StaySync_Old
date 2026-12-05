-- The keyword matcher alone sets an inquiry's category. Staff change status only.
CREATE OR REPLACE FUNCTION public.guard_staff_inquiry_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF current_user = 'postgres' THEN
    RETURN NEW;
  END IF;

  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Staff access is required to update an inquiry'
      USING ERRCODE = '42501';
  END IF;

  IF (TO_JSONB(NEW) - ARRAY['status', 'updated_at']::text[])
     IS DISTINCT FROM
     (TO_JSONB(OLD) - ARRAY['status', 'updated_at']::text[]) THEN
    RAISE EXCEPTION 'Staff may only update inquiry status'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$function$;
