-- Visitors can inquire without an account. They have no table access: the only
-- way in is submit_inquiry, which validates and rate limits. The categorize
-- trigger still runs on the insert.

ALTER TABLE public.inquiries
  ALTER COLUMN guest_id DROP NOT NULL,
  ADD COLUMN contact_name text,
  ADD COLUMN contact_email text,
  ADD COLUMN preferred_check_in date,
  ADD COLUMN preferred_check_out date,
  ADD CONSTRAINT inquiries_sender_present CHECK (
    guest_id IS NOT NULL
    OR (contact_name IS NOT NULL AND contact_email IS NOT NULL)
  );

CREATE FUNCTION public.submit_inquiry(
  p_message text,
  p_category public.inquiry_category,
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
     OR LENGTH(v_subject) > 100 OR p_category IS NULL THEN
    RAISE EXCEPTION 'Check the message, subject and category' USING ERRCODE = '22023';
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

REVOKE ALL ON FUNCTION public.submit_inquiry(text, public.inquiry_category, text, uuid, date, date, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_inquiry(text, public.inquiry_category, text, uuid, date, date, text, text)
  TO anon, authenticated;
