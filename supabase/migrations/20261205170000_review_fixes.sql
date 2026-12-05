-- Review fixes: purge the rejection reason, keep scheduled expiry out of the
-- audit log, and send a live change for every inquiry reply.

CREATE OR REPLACE FUNCTION public.purge_guest_personal_data()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_cutoff date := public.manila_today() - 30;
  v_ids uuid[];
BEGIN
  SELECT COALESCE(ARRAY_AGG(p.id), ARRAY[]::uuid[]) INTO v_ids
  FROM public.profiles AS p
  WHERE p.role = 'guest'::public.user_role
    AND p.full_name <> 'Former guest'
    AND EXISTS (SELECT 1 FROM public.reservations AS r WHERE r.guest_id = p.id)
    AND NOT EXISTS (
      SELECT 1 FROM public.reservations AS r
      WHERE r.guest_id = p.id AND r.check_out > v_cutoff
    );

  UPDATE public.profiles SET full_name = 'Former guest' WHERE id = ANY (v_ids);

  -- "[removed]" (not NULL): confirmed StaySync rows must keep a payment reference.
  UPDATE public.reservations
  SET notes = NULL,
      rejection_reason = NULL,
      payment_reference = CASE WHEN payment_reference IS NULL THEN NULL ELSE '[removed]' END
  WHERE guest_id = ANY (v_ids)
    AND (notes IS NOT NULL OR rejection_reason IS NOT NULL
         OR payment_reference IS DISTINCT FROM '[removed]');

  -- Airbnb entries have no guest account; clear the typed-in name on the same schedule.
  UPDATE public.reservations
  SET manual_guest_name = 'Former guest',
      notes = NULL
  WHERE guest_id IS NULL
    AND check_out <= v_cutoff
    AND (manual_guest_name IS DISTINCT FROM 'Former guest' OR notes IS NOT NULL);

  UPDATE public.reservation_staff_notes AS n
  SET note = '[removed]'
  FROM public.reservations AS r
  WHERE n.reservation_id = r.id
    AND (r.guest_id = ANY (v_ids) OR (r.guest_id IS NULL AND r.check_out <= v_cutoff))
    AND n.note <> '[removed]';

  UPDATE public.inquiry_replies AS ir
  SET message = '[removed]'
  FROM public.inquiries AS i
  WHERE ir.inquiry_id = i.id AND i.guest_id = ANY (v_ids) AND ir.message <> '[removed]';

  UPDATE public.inquiries
  SET message = '[removed]', subject = NULL
  WHERE guest_id = ANY (v_ids) AND (message <> '[removed]' OR subject IS NOT NULL);

  UPDATE public.reviews SET first_name = NULL, comment = NULL
  WHERE guest_id = ANY (v_ids) AND (first_name IS NOT NULL OR comment IS NOT NULL);

  UPDATE public.guest_preferences SET arrival_note = NULL
  WHERE guest_id = ANY (v_ids) AND arrival_note IS NOT NULL;

  UPDATE public.account_deletion_requests SET reason = NULL
  WHERE guest_id = ANY (v_ids) AND reason IS NOT NULL;

  RETURN COALESCE(ARRAY_LENGTH(v_ids, 1), 0);
END;
$function$;

CREATE OR REPLACE FUNCTION public.expire_stale_requests_job()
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

  -- An admin's page may run this job; the cancellations are still not theirs.
  PERFORM set_config('staysync.scheduled', 'on', true);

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
  PERFORM set_config('staysync.scheduled', 'off', true);
  RETURN v_count;
END;
$function$;

CREATE OR REPLACE FUNCTION public.audit_operational_changes()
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
  IF current_setting('staysync.scheduled', true) = 'on' THEN
    RETURN NEW;
  END IF;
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

CREATE OR REPLACE FUNCTION public.follow_inquiry_reply()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  -- Every reply touches the inquiry, so open pages receive a live change.
  IF NEW.from_guest THEN
    UPDATE public.inquiries
    SET status = CASE WHEN status = 'resolved'::public.inquiry_status
          THEN 'in_progress'::public.inquiry_status ELSE status END,
        updated_at = now()
    WHERE id = NEW.inquiry_id;
    INSERT INTO public.staff_notifications (kind, inquiry_id) VALUES ('inquiry_reply', NEW.inquiry_id);
  ELSE
    UPDATE public.inquiries
    SET status = CASE WHEN status = 'new'::public.inquiry_status
          THEN 'in_progress'::public.inquiry_status ELSE status END,
        updated_at = now()
    WHERE id = NEW.inquiry_id;
  END IF;
  RETURN NEW;
END;
$function$;
