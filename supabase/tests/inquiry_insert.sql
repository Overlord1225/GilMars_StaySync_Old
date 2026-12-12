-- Checks for migration no_direct_inquiry_insert. BEGIN ... ROLLBACK: nothing is kept.
-- A failed step raises "FAILED: ..."; success returns one row, 'inquiry insert checks passed'.
-- Needs an active guest and an active unit.

BEGIN;

DO $run$
DECLARE
  v_guest uuid;
  v_unit uuid;
BEGIN
  SELECT id INTO v_guest FROM public.profiles WHERE role = 'guest' AND is_active ORDER BY created_at LIMIT 1;
  SELECT id INTO v_unit FROM public.units WHERE is_active ORDER BY name LIMIT 1;
  IF v_guest IS NULL OR v_unit IS NULL THEN
    RAISE EXCEPTION 'Missing fixture: need a guest and an active unit';
  END IF;

  PERFORM set_config('request.jwt.claims',
    json_build_object('sub', v_guest, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  BEGIN
    INSERT INTO public.inquiries (guest_id, message) VALUES (v_guest, 'direct insert');
    RAISE EXCEPTION 'FAILED: a guest inserted an inquiry directly';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;

  -- The RPC still works.
  PERFORM public.submit_inquiry('is this unit free?', p_unit_id => v_unit);

  RESET ROLE;
END;
$run$;

SELECT 'inquiry insert checks passed' AS result;

ROLLBACK;
