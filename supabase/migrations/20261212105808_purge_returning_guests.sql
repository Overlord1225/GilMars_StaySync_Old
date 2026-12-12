-- The purge skipped anyone already named 'Former guest', so a returning guest's
-- later details were never cleared. It now looks at every guest whose last stay
-- is over 30 days old, and leaves anything written in the last 30 days.

CREATE OR REPLACE FUNCTION public.purge_guest_personal_data()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_cutoff date := public.manila_today() - 30;
  -- Text written since then stays, so a returning guest's open inquiry survives.
  v_since timestamptz := now() - interval '30 days';
  v_ids uuid[];
BEGIN
  SELECT COALESCE(ARRAY_AGG(p.id), ARRAY[]::uuid[]) INTO v_ids
  FROM public.profiles AS p
  WHERE p.role = 'guest'::public.user_role
    AND EXISTS (SELECT 1 FROM public.reservations AS r WHERE r.guest_id = p.id)
    AND NOT EXISTS (
      SELECT 1 FROM public.reservations AS r
      WHERE r.guest_id = p.id AND r.check_out > v_cutoff
    );

  UPDATE public.profiles SET full_name = 'Former guest'
  WHERE id = ANY (v_ids)
    AND full_name <> 'Former guest'
    AND COALESCE(updated_at, created_at) < v_since;

  -- "[removed]" (not NULL): confirmed StaySync rows must keep a payment reference.
  UPDATE public.reservations
  SET notes = NULL,
      rejection_reason = NULL,
      payment_reference = CASE WHEN payment_reference IS NULL THEN NULL ELSE '[removed]' END
  WHERE guest_id = ANY (v_ids)
    AND (notes IS NOT NULL OR rejection_reason IS NOT NULL
         OR payment_reference <> '[removed]');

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
  WHERE ir.inquiry_id = i.id AND i.guest_id = ANY (v_ids) AND ir.message <> '[removed]'
    AND COALESCE(i.updated_at, i.created_at) < v_since;

  UPDATE public.inquiries
  SET message = '[removed]', subject = NULL
  WHERE guest_id = ANY (v_ids) AND (message <> '[removed]' OR subject IS NOT NULL)
    AND COALESCE(updated_at, created_at) < v_since;

  UPDATE public.reviews SET first_name = NULL, comment = NULL
  WHERE guest_id = ANY (v_ids) AND (first_name IS NOT NULL OR comment IS NOT NULL)
    AND created_at < v_since;

  UPDATE public.guest_preferences SET arrival_note = NULL
  WHERE guest_id = ANY (v_ids) AND arrival_note IS NOT NULL
    AND updated_at < v_since;

  UPDATE public.account_deletion_requests SET reason = NULL
  WHERE guest_id = ANY (v_ids) AND reason IS NOT NULL
    AND created_at < v_since;

  RETURN COALESCE(ARRAY_LENGTH(v_ids, 1), 0);
END;
$function$;
