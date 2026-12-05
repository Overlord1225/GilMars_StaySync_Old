-- Guest reviews of completed stays, and a record of confirmation emails.

CREATE TABLE public.reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id uuid NOT NULL UNIQUE REFERENCES public.reservations(id) ON DELETE CASCADE,
  unit_id uuid NOT NULL REFERENCES public.units(id) ON DELETE CASCADE,
  guest_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text CHECK (char_length(comment) <= 1000),
  first_name text,
  hidden_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX reviews_unit_id_idx ON public.reviews (unit_id);
CREATE INDEX reviews_guest_id_idx ON public.reviews (guest_id);

ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.reviews FROM anon, authenticated;
GRANT SELECT ON public.reviews TO authenticated;
CREATE POLICY reviews_select ON public.reviews FOR SELECT TO authenticated
  USING (guest_id = (SELECT auth.uid()) OR (SELECT public.is_admin()));

CREATE FUNCTION public.submit_review(p_reservation_id uuid, p_rating integer, p_comment text DEFAULT NULL)
RETURNS public.reviews
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $function$
DECLARE
  v_reservation public.reservations%ROWTYPE;
  v_review public.reviews%ROWTYPE;
BEGIN
  IF NOT public.is_active_guest() THEN
    RAISE EXCEPTION 'A guest account is required to review a stay' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v_reservation FROM public.reservations
  WHERE id = p_reservation_id AND guest_id = auth.uid();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Reservation not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_reservation.status <> 'completed'::public.reservation_status THEN
    RAISE EXCEPTION 'Only a completed stay can be reviewed' USING ERRCODE = '55000';
  END IF;

  INSERT INTO public.reviews (reservation_id, unit_id, guest_id, rating, comment, first_name)
  SELECT v_reservation.id, v_reservation.unit_id, p.id, p_rating,
         NULLIF(BTRIM(p_comment), ''),
         NULLIF(split_part(BTRIM(p.full_name), ' ', 1), '')
  FROM public.profiles AS p WHERE p.id = auth.uid()
  RETURNING * INTO v_review;
  RETURN v_review;
END;
$function$;
REVOKE ALL ON FUNCTION public.submit_review(uuid, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_review(uuid, integer, text) TO authenticated;

-- The only public read: no ids of guests or reservations leave the database.
CREATE FUNCTION public.get_unit_reviews(p_unit_id uuid)
RETURNS TABLE (rating integer, comment text, first_name text, created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $function$
  SELECT r.rating, r.comment, r.first_name, r.created_at
  FROM public.reviews AS r
  JOIN public.units AS u ON u.id = r.unit_id AND u.is_active
  WHERE r.unit_id = p_unit_id AND r.hidden_at IS NULL
  ORDER BY r.created_at DESC;
$function$;
REVOKE ALL ON FUNCTION public.get_unit_reviews(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_unit_reviews(uuid) TO anon, authenticated;

CREATE FUNCTION public.hide_review(p_review_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $function$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access is required to hide a review' USING ERRCODE = '42501';
  END IF;
  UPDATE public.reviews SET hidden_at = now() WHERE id = p_review_id AND hidden_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Review not found' USING ERRCODE = 'P0002';
  END IF;
  PERFORM public.log_staff_action('review_hidden', 'reviews', p_review_id, NULL);
END;
$function$;
REVOKE ALL ON FUNCTION public.hide_review(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hide_review(uuid) TO authenticated;

-- Written only by the send-confirmation function. A row with sent_at NULL is a
-- send in progress (or one that crashed and may be claimed again).
CREATE TABLE public.reservation_emails (
  reservation_id uuid PRIMARY KEY REFERENCES public.reservations(id) ON DELETE CASCADE,
  claimed_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz
);
ALTER TABLE public.reservation_emails ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.reservation_emails FROM anon, authenticated;
GRANT SELECT ON public.reservation_emails TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reservation_emails TO service_role;
CREATE POLICY reservation_emails_select ON public.reservation_emails FOR SELECT TO authenticated
  USING ((SELECT public.is_admin()));

-- Everything the email states, taken from the database. Mirrors src/lib/pricing.ts.
CREATE FUNCTION public.confirmation_email_data(p_reservation_id uuid)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $function$
  SELECT jsonb_build_object(
    'email', p.email,
    'name', p.full_name,
    'reference', 'GM-' || upper(left(r.id::text, 8)),
    'room', u.name,
    'stay_type', r.stay_type,
    'check_in', r.check_in,
    'check_out', r.check_out,
    'guests', r.num_guests,
    'paid', COALESCE(r.deposit_amount, 0),
    'total', CASE WHEN r.stay_type = 'day_tour' THEN
        CASE
          WHEN r.num_guests <= 2 THEN u.day_tour_price
          WHEN r.num_guests = 3 THEN COALESCE(u.day_tour_price_3_guests, u.day_tour_price)
          ELSE COALESCE(u.day_tour_price_4_guests, u.day_tour_price)
               + COALESCE(u.day_tour_extra_guest_fee, 0) * (r.num_guests - 4)
        END
      ELSE (r.check_out - r.check_in) * CASE
          WHEN r.num_guests <= 2 THEN u.price_per_night
          WHEN r.num_guests = 3 THEN COALESCE(u.price_3_guests, u.price_per_night)
          ELSE COALESCE(u.price_4_guests, u.price_per_night)
               + COALESCE(u.extra_guest_fee, 0) * (r.num_guests - 4)
        END
      END
  )
  FROM public.reservations AS r
  JOIN public.profiles AS p ON p.id = r.guest_id
  JOIN public.units AS u ON u.id = r.unit_id
  WHERE r.id = p_reservation_id
    AND r.source = 'staysync'::public.reservation_source
    AND r.status = 'confirmed'::public.reservation_status;
$function$;
REVOKE ALL ON FUNCTION public.confirmation_email_data(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirmation_email_data(uuid) TO service_role;

-- The purge now also removes the reviewer's name and comment; ratings stay.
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
      payment_reference = CASE WHEN payment_reference IS NULL THEN NULL ELSE '[removed]' END
  WHERE guest_id = ANY (v_ids)
    AND (notes IS NOT NULL OR payment_reference IS DISTINCT FROM '[removed]');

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
