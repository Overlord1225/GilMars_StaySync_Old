-- Reviews and confirmation-email access. Everything runs inside BEGIN ... ROLLBACK.
-- A failed step raises "FAILED: ..."; success returns one row, 'reviews passed'.
-- Needs an active guest, an active admin or super admin, and an active unit.

BEGIN;

CREATE FUNCTION pg_temp.act_as(p_user uuid) RETURNS void LANGUAGE sql AS $f$
  SELECT set_config('request.jwt.claims',
    json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$f$;

DO $run$
DECLARE
  v_guest uuid;
  v_admin uuid;
  v_unit uuid;
  v_res uuid := gen_random_uuid();
  v_review uuid;
BEGIN
  SELECT id INTO v_guest FROM public.profiles WHERE role = 'guest' AND is_active ORDER BY created_at LIMIT 1;
  SELECT id INTO v_admin FROM public.profiles WHERE role IN ('admin', 'super_admin') AND is_active LIMIT 1;
  SELECT id INTO v_unit FROM public.units WHERE is_active ORDER BY name LIMIT 1;
  IF v_guest IS NULL OR v_admin IS NULL OR v_unit IS NULL THEN
    RAISE EXCEPTION 'Missing fixture';
  END IF;

  INSERT INTO public.reservations (id, unit_id, guest_id, source, check_in, check_out, num_guests, status)
  VALUES (v_res, v_unit, v_guest, 'staysync', DATE '2001-01-01', DATE '2001-01-02', 2, 'pending');

  PERFORM pg_temp.act_as(v_guest);
  BEGIN
    PERFORM public.submit_review(v_res, 5, 'too early');
    RAISE EXCEPTION 'FAILED: reviewed a stay that is not completed';
  EXCEPTION WHEN SQLSTATE '55000' THEN NULL;
  END;

  PERFORM pg_temp.act_as(v_admin);
  UPDATE public.reservations SET status = 'completed' WHERE id = v_res;
  PERFORM pg_temp.act_as(v_guest);
  SELECT id INTO v_review FROM public.submit_review(v_res, 5, 'review test comment');
  BEGIN
    PERFORM public.submit_review(v_res, 4, 'again');
    RAISE EXCEPTION 'FAILED: second review accepted';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
  BEGIN
    PERFORM public.hide_review(v_review);
    RAISE EXCEPTION 'FAILED: guest hid a review';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  PERFORM pg_temp.act_as(v_admin);
  BEGIN
    PERFORM public.submit_review(v_res, 1, 'staff');
    RAISE EXCEPTION 'FAILED: staff wrote a review';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM public.hide_review(v_review);
  IF EXISTS (SELECT 1 FROM public.get_unit_reviews(v_unit) WHERE comment = 'review test comment') THEN
    RAISE EXCEPTION 'FAILED: hidden review is still public';
  END IF;

  IF has_function_privilege('authenticated', 'public.confirmation_email_data(uuid)', 'EXECUTE')
     OR has_table_privilege('authenticated', 'public.reservation_emails', 'INSERT')
     OR has_table_privilege('authenticated', 'public.reviews', 'INSERT')
     OR has_table_privilege('anon', 'public.reviews', 'SELECT') THEN
    RAISE EXCEPTION 'FAILED: a client role has too much access';
  END IF;
END;
$run$;

SELECT 'reviews passed' AS result;
ROLLBACK;
