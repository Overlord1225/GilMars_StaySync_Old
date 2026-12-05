-- GilMars' two real units (Building F 122, Building G 530) cannot be deleted.
-- Only the database owner can change the flag.

ALTER TABLE public.units ADD COLUMN is_protected boolean NOT NULL DEFAULT false;

UPDATE public.units SET is_protected = true
WHERE id IN (
  '44d0cf4a-b4fa-4070-b8a5-a433c3c3e9a5',
  '7864ee2c-b287-4cfb-8bcd-3729525a6dd2'
);

CREATE FUNCTION public.guard_protected_units()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.is_protected THEN
      RAISE EXCEPTION 'This unit is protected and cannot be deleted' USING ERRCODE = '42501';
    END IF;
    RETURN OLD;
  END IF;
  IF current_user <> 'postgres' THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.is_protected THEN
        RAISE EXCEPTION 'Unit protection cannot be changed' USING ERRCODE = '42501';
      END IF;
    ELSIF NEW.is_protected IS DISTINCT FROM OLD.is_protected THEN
      RAISE EXCEPTION 'Unit protection cannot be changed' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER units_guard_protected
  BEFORE INSERT OR UPDATE OR DELETE ON public.units
  FOR EACH ROW EXECUTE FUNCTION public.guard_protected_units();
