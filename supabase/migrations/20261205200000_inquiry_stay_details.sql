-- An inquiry carries the facts staff need to check availability: the room (now
-- required), the type of stay and the number of guests. Old rows keep NULLs.

ALTER TABLE public.inquiries
  ADD COLUMN stay_type text CHECK (stay_type IN ('overnight', 'day_tour')),
  ADD COLUMN guests integer CHECK (guests > 0);

-- The signature changes, so drop the old one instead of leaving an overload.
DROP FUNCTION public.submit_inquiry(text, public.inquiry_category, text, uuid, date, date, text, text);

CREATE FUNCTION public.submit_inquiry(
  p_message text,
  p_category public.inquiry_category DEFAULT NULL,
  p_subject text DEFAULT NULL,
  p_unit_id uuid DEFAULT NULL,
  p_check_in date DEFAULT NULL,
  p_check_out date DEFAULT NULL,
  p_name text DEFAULT NULL,
  p_email text DEFAULT NULL,
  p_stay_type text DEFAULT NULL,
  p_guests integer DEFAULT NULL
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
  v_unit public.units%ROWTYPE;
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
  SELECT * INTO v_unit FROM public.units WHERE id = p_unit_id AND is_active = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Choose an active unit' USING ERRCODE = '22023';
  END IF;
  IF p_stay_type IS NOT NULL AND p_stay_type NOT IN ('overnight', 'day_tour') THEN
    RAISE EXCEPTION 'Check the type of stay' USING ERRCODE = '22023';
  END IF;
  IF p_stay_type = 'day_tour' AND (v_unit.day_tour_price IS NULL OR p_check_out IS NOT NULL) THEN
    RAISE EXCEPTION 'Check the type of stay' USING ERRCODE = '22023';
  END IF;
  IF p_guests < 1 OR p_guests > v_unit.capacity THEN
    RAISE EXCEPTION 'Check the number of guests' USING ERRCODE = '22023';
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
    contact_name, contact_email, preferred_check_in, preferred_check_out,
    stay_type, guests, created_at
  ) VALUES (
    v_guest_id, p_unit_id, v_subject, v_message, p_category,
    v_name, v_email, p_check_in, p_check_out,
    p_stay_type, p_guests, now()
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.submit_inquiry(text, public.inquiry_category, text, uuid, date, date, text, text, text, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_inquiry(text, public.inquiry_category, text, uuid, date, date, text, text, text, integer)
  TO anon, authenticated;
