-- 1. The guest no longer picks a category; the keyword trigger alone decides.
-- 2. A staff reply moves a new inquiry to in progress.
-- 3. A signed-in guest can answer in their own inquiry thread.

-- Same signature; p_category only gains a default and is no longer required.
CREATE OR REPLACE FUNCTION public.submit_inquiry(
  p_message text,
  p_category public.inquiry_category DEFAULT NULL,
  p_subject text DEFAULT NULL,
  p_unit_id uuid DEFAULT NULL,
  p_check_in date DEFAULT NULL,
  p_check_out date DEFAULT NULL,
  p_name text DEFAULT NULL,
  p_email text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_guest_id uuid := auth.uid();
  v_message text := BTRIM(p_message);
  v_subject text := NULLIF(BTRIM(p_subject), '');
  v_name text := NULLIF(BTRIM(p_name), '');
  v_email text := LOWER(NULLIF(BTRIM(p_email), ''));
BEGIN
  IF v_guest_id IS NOT NULL THEN
    IF NOT public.is_active_guest() THEN
      RAISE EXCEPTION 'An active guest account is required' USING ERRCODE = '42501';
    END IF;
    -- The profile is the source of a signed-in guest's name and email.
    v_name := NULL;
    v_email := NULL;
  ELSIF v_name IS NULL OR LENGTH(v_name) > 100
     OR v_email IS NULL OR LENGTH(v_email) > 254
     OR v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' THEN
    RAISE EXCEPTION 'A name and a valid email address are required' USING ERRCODE = '22023';
  END IF;

  IF v_message IS NULL OR v_message = '' OR LENGTH(v_message) > 1000
     OR LENGTH(v_subject) > 100 THEN
    RAISE EXCEPTION 'Check the message and subject' USING ERRCODE = '22023';
  END IF;
  IF p_unit_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.units WHERE id = p_unit_id AND is_active = true) THEN
    RAISE EXCEPTION 'Choose an active unit' USING ERRCODE = '22023';
  END IF;
  IF (p_check_out IS NOT NULL AND (p_check_in IS NULL OR p_check_out <= p_check_in))
     OR p_check_in < (now() AT TIME ZONE 'Asia/Manila')::date THEN
    RAISE EXCEPTION 'Check the preferred dates' USING ERRCODE = '22023';
  END IF;

  -- Limits: 3 an hour per sender, and 30 an hour from all visitors together,
  -- because a visitor can type any email address.
  IF v_guest_id IS NULL THEN
    PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('submit_inquiry', 0));
    IF (SELECT COUNT(*) FROM public.inquiries
        WHERE guest_id IS NULL AND contact_email = v_email
          AND created_at > now() - interval '1 hour') >= 3
       OR (SELECT COUNT(*) FROM public.inquiries
           WHERE guest_id IS NULL AND created_at > now() - interval '1 hour') >= 30 THEN
      RAISE EXCEPTION 'Too many inquiries. Please try again later.' USING ERRCODE = '54000';
    END IF;
  END IF;

  INSERT INTO public.inquiries (
    guest_id, unit_id, subject, message, guest_category,
    contact_name, contact_email, preferred_check_in, preferred_check_out, created_at
  ) VALUES (
    v_guest_id, p_unit_id, v_subject, v_message, p_category,
    v_name, v_email, p_check_in, p_check_out, now()
  );
END;
$function$;

-- staff_id is the author; from_guest says which side wrote the message.
ALTER TABLE public.inquiry_replies ADD COLUMN from_guest boolean NOT NULL DEFAULT false;

ALTER POLICY inquiry_replies_insert_staff ON public.inquiry_replies
  WITH CHECK (public.is_admin() AND staff_id = (SELECT auth.uid()) AND NOT from_guest);

-- Guests write only through this function, so the staff insert policy is unchanged
-- apart from never claiming to be the guest.
CREATE FUNCTION public.add_guest_inquiry_reply(p_inquiry_id uuid, p_message text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF NOT public.is_active_guest() OR NOT EXISTS (
    SELECT 1 FROM public.inquiries
    WHERE id = p_inquiry_id AND guest_id = auth.uid() AND deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'You can reply only to your own inquiry' USING ERRCODE = '42501';
  END IF;
  IF (SELECT COUNT(*) FROM public.inquiry_replies
      WHERE staff_id = auth.uid() AND from_guest AND created_at > now() - interval '1 hour') >= 10 THEN
    RAISE EXCEPTION 'Too many replies. Please try again later.' USING ERRCODE = '54000';
  END IF;
  INSERT INTO public.inquiry_replies (inquiry_id, staff_id, message, from_guest)
  VALUES (p_inquiry_id, auth.uid(), BTRIM(p_message), true);
END;
$function$;
REVOKE ALL ON FUNCTION public.add_guest_inquiry_reply(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.add_guest_inquiry_reply(uuid, text) TO authenticated;

CREATE FUNCTION public.follow_inquiry_reply()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF NEW.from_guest THEN
    UPDATE public.inquiries SET status = 'in_progress'::public.inquiry_status, updated_at = now()
    WHERE id = NEW.inquiry_id AND status = 'resolved'::public.inquiry_status;
    INSERT INTO public.staff_notifications (kind, inquiry_id) VALUES ('inquiry_reply', NEW.inquiry_id);
  ELSE
    UPDATE public.inquiries SET status = 'in_progress'::public.inquiry_status, updated_at = now()
    WHERE id = NEW.inquiry_id AND status = 'new'::public.inquiry_status;
  END IF;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.follow_inquiry_reply() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER inquiry_replies_follow
  AFTER INSERT ON public.inquiry_replies
  FOR EACH ROW EXECUTE FUNCTION public.follow_inquiry_reply();
