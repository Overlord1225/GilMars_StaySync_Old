-- Reservation and inquiry actions by staff are logged in the same transaction as
-- the change, like audit_staff_profile_changes. Guest and scheduled changes are
-- not logged.

CREATE FUNCTION public.audit_operational_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_actor public.profiles%ROWTYPE;
  v_actions text[] := ARRAY[]::text[];
  v_action text;
  v_new jsonb := to_jsonb(NEW);
  v_old jsonb := CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(OLD) ELSE '{}'::jsonb END;
BEGIN
  SELECT * INTO v_actor
  FROM public.profiles AS p
  WHERE p.id = auth.uid() AND p.is_active AND p.role IN ('admin', 'super_admin');
  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'reservations' THEN
    IF TG_OP = 'INSERT' THEN
      v_actions := array_append(v_actions, 'reservation.added');
    ELSE
      IF v_new->>'status' IS DISTINCT FROM v_old->>'status' THEN
        v_actions := v_actions || ('reservation.' || (v_new->>'status'));
      END IF;
      IF v_old->>'paid_at' IS NULL AND v_new->>'paid_at' IS NOT NULL THEN
        v_actions := array_append(v_actions, 'reservation.deposit');
      END IF;
      IF v_new->>'rescheduled_at' IS DISTINCT FROM v_old->>'rescheduled_at' THEN
        v_actions := array_append(v_actions, 'reservation.rescheduled');
      END IF;
    END IF;
  ELSE
    IF v_new->>'status' IS DISTINCT FROM v_old->>'status' THEN
      v_actions := array_append(v_actions, 'inquiry.status');
    END IF;
    IF v_new->>'category' IS DISTINCT FROM v_old->>'category' THEN
      v_actions := array_append(v_actions, 'inquiry.category');
    END IF;
  END IF;

  -- Only workflow fields: no names, references or message text in the log.
  FOREACH v_action IN ARRAY v_actions LOOP
    INSERT INTO public.audit_log
      (actor_id, actor_email, actor_role, action, target_table, target_id, target_details)
    VALUES (
      v_actor.id, v_actor.email, v_actor.role, v_action, TG_TABLE_NAME, NEW.id,
      jsonb_strip_nulls(jsonb_build_object(
        'status', v_new->>'status',
        'category', v_new->>'category',
        'check_in', v_new->>'check_in',
        'check_out', v_new->>'check_out'
      ))
    );
  END LOOP;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.audit_operational_changes() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER reservations_audit_changes
  AFTER INSERT OR UPDATE ON public.reservations
  FOR EACH ROW EXECUTE FUNCTION public.audit_operational_changes();

CREATE TRIGGER inquiries_audit_changes
  AFTER UPDATE OF status, category ON public.inquiries
  FOR EACH ROW EXECUTE FUNCTION public.audit_operational_changes();
