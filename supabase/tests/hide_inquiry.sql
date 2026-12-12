-- Hiding an inquiry: who may do it and who still sees it. Everything runs inside
-- BEGIN ... ROLLBACK, so nothing is kept. Run the whole file at once.
-- A failed step raises "FAILED: ..."; success returns one row, 'hide inquiry passed'.
-- Needs an active guest and an active admin or super admin.

BEGIN;

CREATE FUNCTION pg_temp.act_as(p_user uuid) RETURNS void LANGUAGE sql AS $f$
  SELECT set_config('request.jwt.claims',
    json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$f$;

CREATE TEMP TABLE fixture (guest uuid, admin uuid, inquiry uuid) ON COMMIT DROP;
GRANT SELECT ON fixture TO authenticated;

DO $run$
DECLARE
  v_guest uuid;
  v_admin uuid;
  v_id uuid;
BEGIN
  SELECT id INTO v_guest FROM public.profiles WHERE role = 'guest' AND is_active ORDER BY created_at LIMIT 1;
  SELECT id INTO v_admin FROM public.profiles WHERE role IN ('admin', 'super_admin') AND is_active LIMIT 1;
  IF v_guest IS NULL OR v_admin IS NULL THEN
    RAISE EXCEPTION 'Missing fixture: need a guest and an admin';
  END IF;

  PERFORM pg_temp.act_as(v_guest);
  INSERT INTO public.inquiries (guest_id, subject, message)
  VALUES (v_guest, 'hide test', 'hide test') RETURNING id INTO v_id;
  INSERT INTO fixture VALUES (v_guest, v_admin, v_id);

  BEGIN
    PERFORM public.hide_inquiry(v_id);
    RAISE EXCEPTION 'FAILED: guest hid an inquiry';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  PERFORM pg_temp.act_as(v_admin);
  INSERT INTO public.inquiry_replies (inquiry_id, staff_id, message)
  VALUES (v_id, v_admin, 'reply');
END;
$run$;

-- A direct write, as the real database role PostgREST uses.
SELECT pg_temp.act_as(admin) FROM fixture;
SET LOCAL ROLE authenticated;
DO $run$
BEGIN
  BEGIN
    UPDATE public.inquiries i SET deleted_at = now() FROM fixture f WHERE i.id = f.inquiry;
    RAISE EXCEPTION 'FAILED: deleted_at changed without hide_inquiry';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$run$;
RESET ROLE;

-- Only submit_inquiry and the database can insert; the trigger still clears
-- a forged deleted_at.
DO $run$
DECLARE
  v_new uuid;
BEGIN
  INSERT INTO public.inquiries (guest_id, subject, message, deleted_at)
  SELECT guest, 'hide test 2', 'hide test', now() FROM fixture
  RETURNING id INTO v_new;
  IF EXISTS (SELECT 1 FROM public.inquiries WHERE id = v_new AND deleted_at IS NOT NULL) THEN
    RAISE EXCEPTION 'FAILED: inquiry was inserted already hidden';
  END IF;
END;
$run$;
RESET ROLE;

SELECT pg_temp.act_as(admin) FROM fixture;
DO $run$
DECLARE
  v_id uuid := (SELECT inquiry FROM fixture);
BEGIN
  PERFORM public.hide_inquiry(v_id);
  IF NOT EXISTS (SELECT 1 FROM public.inquiries WHERE id = v_id AND deleted_at IS NOT NULL) THEN
    RAISE EXCEPTION 'FAILED: deleted_at was not set';
  END IF;
  IF (SELECT count(*) FROM public.audit_log WHERE action = 'inquiry_deleted' AND target_id = v_id) <> 1 THEN
    RAISE EXCEPTION 'FAILED: no single audit row';
  END IF;

  BEGIN
    PERFORM public.hide_inquiry(v_id);
    RAISE EXCEPTION 'FAILED: hid the same inquiry twice';
  EXCEPTION WHEN no_data_found THEN NULL;
  END;
END;
$run$;

-- RLS: switch to the real database role.
SELECT pg_temp.act_as(guest) FROM fixture;
SET LOCAL ROLE authenticated;
DO $run$
BEGIN
  IF EXISTS (SELECT 1 FROM public.inquiries i JOIN fixture f ON i.id = f.inquiry)
     OR EXISTS (SELECT 1 FROM public.inquiry_replies r JOIN fixture f ON r.inquiry_id = f.inquiry) THEN
    RAISE EXCEPTION 'FAILED: guest still sees a hidden inquiry or its reply';
  END IF;
END;
$run$;
RESET ROLE;

SELECT pg_temp.act_as(admin) FROM fixture;
SET LOCAL ROLE authenticated;
DO $run$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.inquiries i JOIN fixture f ON i.id = f.inquiry) THEN
    RAISE EXCEPTION 'FAILED: admin lost the hidden row';
  END IF;
END;
$run$;
RESET ROLE;

SELECT 'hide inquiry passed' AS result;

ROLLBACK;
