-- In-app notifications for staff. Rows hold no personal data: only a kind and the
-- record it points to. Read state is one "seen up to" time per staff member.

CREATE TABLE public.staff_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN (
    'booking_request', 'payment_reference', 'guest_cancelled', 'expiring',
    'inquiry', 'complaint', 'inquiry_reply'
  )),
  reservation_id uuid REFERENCES public.reservations(id) ON DELETE CASCADE,
  inquiry_id uuid REFERENCES public.inquiries(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX staff_notifications_created_at_idx ON public.staff_notifications (created_at DESC);
CREATE INDEX staff_notifications_reservation_id_idx ON public.staff_notifications (reservation_id);
CREATE INDEX staff_notifications_inquiry_id_idx ON public.staff_notifications (inquiry_id);

CREATE TABLE public.staff_notification_seen (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  seen_at timestamptz NOT NULL
);

ALTER TABLE public.staff_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_notification_seen ENABLE ROW LEVEL SECURITY;

CREATE POLICY staff_notifications_select_admin ON public.staff_notifications
  FOR SELECT TO authenticated USING ((SELECT public.is_admin()));
CREATE POLICY staff_notification_seen_select_own ON public.staff_notification_seen
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

REVOKE ALL ON public.staff_notifications, public.staff_notification_seen FROM anon, authenticated;
GRANT SELECT ON public.staff_notifications, public.staff_notification_seen TO authenticated;

CREATE FUNCTION public.mark_staff_notifications_seen()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Staff access is required' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.staff_notification_seen (user_id, seen_at)
  VALUES (auth.uid(), now())
  ON CONFLICT (user_id) DO UPDATE SET seen_at = excluded.seen_at;
END;
$function$;
REVOKE ALL ON FUNCTION public.mark_staff_notifications_seen() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mark_staff_notifications_seen() TO authenticated;

CREATE FUNCTION public.notify_staff_reservation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF NEW.source <> 'staysync'::public.reservation_source THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.status = 'pending'::public.reservation_status THEN
      INSERT INTO public.staff_notifications (kind, reservation_id)
      VALUES ('booking_request', NEW.id);
    END IF;
  ELSIF auth.uid() = NEW.guest_id THEN
    IF NEW.payment_reference IS DISTINCT FROM OLD.payment_reference THEN
      INSERT INTO public.staff_notifications (kind, reservation_id)
      VALUES ('payment_reference', NEW.id);
    END IF;
    IF NEW.status = 'cancelled'::public.reservation_status AND OLD.status IS DISTINCT FROM NEW.status THEN
      INSERT INTO public.staff_notifications (kind, reservation_id)
      VALUES ('guest_cancelled', NEW.id);
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.notify_staff_reservation() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER reservations_notify_staff
  AFTER INSERT OR UPDATE ON public.reservations
  FOR EACH ROW EXECUTE FUNCTION public.notify_staff_reservation();

CREATE FUNCTION public.notify_staff_inquiry()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  INSERT INTO public.staff_notifications (kind, inquiry_id)
  VALUES (
    CASE WHEN NEW.category = 'complaint'::public.inquiry_category THEN 'complaint' ELSE 'inquiry' END,
    NEW.id
  );
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.notify_staff_inquiry() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER inquiries_notify_staff
  AFTER INSERT ON public.inquiries
  FOR EACH ROW EXECUTE FUNCTION public.notify_staff_inquiry();

-- Once per request, in its last 6 hours; the hourly job below calls this.
CREATE FUNCTION public.notify_expiring_requests()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  INSERT INTO public.staff_notifications (kind, reservation_id)
  SELECT 'expiring', r.id
  FROM public.reservations AS r
  CROSS JOIN public.booking_rules AS b
  WHERE b.id = true
    AND r.status = 'pending'::public.reservation_status
    AND r.source = 'staysync'::public.reservation_source
    AND r.paid_at IS NULL
    AND NULLIF(BTRIM(r.payment_reference), '') IS NULL
    AND r.created_at < now() - make_interval(hours => b.pending_expiry_hours) + interval '6 hours'
    AND NOT EXISTS (
      SELECT 1 FROM public.staff_notifications AS n
      WHERE n.reservation_id = r.id AND n.kind = 'expiring'
    );
$function$;
REVOKE ALL ON FUNCTION public.notify_expiring_requests() FROM PUBLIC, anon, authenticated;

SELECT cron.schedule(
  'expire-stale-requests',
  '7 * * * *',
  $$SELECT public.expire_stale_requests_job(); SELECT public.notify_expiring_requests();$$
);

-- The publication was empty, so no page ever received a live change.
-- RLS still decides which rows each subscriber receives.
ALTER PUBLICATION supabase_realtime
  ADD TABLE public.reservations, public.inquiries, public.staff_notifications;
