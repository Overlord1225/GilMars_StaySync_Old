-- Checks for migration harden_reservation_flow. BEGIN ... ROLLBACK: nothing is kept.
-- Same chk() helper as exploit_checks.sql. Every row in the result must have pass = true.

BEGIN;

CREATE TEMP TABLE fx (k text PRIMARY KEY, v text NOT NULL) ON COMMIT DROP;
CREATE TEMP TABLE acc (n serial, code text, descr text, who text, got text, expect text, pass boolean) ON COMMIT DROP;

CREATE FUNCTION pg_temp.chk(p_code text, p_descr text, p_role text, p_sub text, p_stmt text, p_expect text)
RETURNS void LANGUAGE plpgsql AS $f$
DECLARE
  v_stmt text := p_stmt;
  v_got text;
  v_n bigint := 0;
  v_ok boolean;
  r record;
BEGIN
  FOR r IN SELECT k, v FROM fx LOOP
    v_stmt := replace(v_stmt, '{' || r.k || '}', r.v);
  END LOOP;
  BEGIN
    IF p_role = 'anon' THEN
      PERFORM set_config('request.jwt.claims', '{"role":"anon"}', true);
    ELSIF p_role = 'postgres' THEN
      NULL;
    ELSIF p_role = 'service_role' THEN
      PERFORM set_config('request.jwt.claims', '{"role":"service_role"}', true);
    ELSE
      PERFORM set_config('request.jwt.claims',
        json_build_object('sub', (SELECT v FROM fx WHERE k = p_sub), 'role', 'authenticated')::text, true);
    END IF;
    IF p_role <> 'postgres' THEN
      EXECUTE format('SET LOCAL ROLE %I', p_role);
    END IF;
    IF v_stmt ILIKE 'select count%' THEN
      EXECUTE v_stmt INTO v_n;
    ELSE
      EXECUTE v_stmt;
      GET DIAGNOSTICS v_n = ROW_COUNT;
    END IF;
    RESET ROLE;
    v_got := 'rows=' || v_n;
  EXCEPTION WHEN OTHERS THEN
    RESET ROLE;
    v_got := 'err:' || SQLSTATE;
  END;
  v_ok := CASE p_expect
    WHEN 'blocked' THEN v_got LIKE 'err:%' OR v_got = 'rows=0'
    WHEN 'ok'      THEN v_got LIKE 'rows=%'
    WHEN 'rows>=1' THEN v_got LIKE 'rows=%' AND v_n >= 1
    WHEN 'err'     THEN v_got LIKE 'err:%'
    ELSE v_got = p_expect
  END;
  INSERT INTO acc (code, descr, who, got, expect, pass)
  VALUES (p_code, p_descr, CASE WHEN p_role = 'authenticated' THEN p_sub ELSE p_role END, v_got, p_expect, v_ok);
END;
$f$;

DO $run$
DECLARE
  t date := public.manila_today();
  v_g1 uuid; v_g2 uuid; v_adm uuid; v_unit uuid;
  v_a uuid := gen_random_uuid(); v_b uuid := gen_random_uuid(); v_c uuid := gen_random_uuid();
  v_old uuid := gen_random_uuid(); v_future uuid := gen_random_uuid(); v_done uuid := gen_random_uuid();
BEGIN
  SELECT id INTO v_g1 FROM public.profiles WHERE role = 'guest' AND is_active ORDER BY (email = 'guest@example.com') DESC, created_at LIMIT 1;
  SELECT id INTO v_g2 FROM public.profiles WHERE role = 'guest' AND is_active AND id <> v_g1 ORDER BY created_at LIMIT 1;
  SELECT id INTO v_adm FROM public.profiles WHERE role IN ('admin', 'super_admin') AND is_active LIMIT 1;
  SELECT id INTO v_unit FROM public.units WHERE is_active ORDER BY name DESC LIMIT 1;
  IF v_g1 IS NULL OR v_g2 IS NULL OR v_adm IS NULL OR v_unit IS NULL THEN
    RAISE EXCEPTION 'Missing fixture: need 2 guests, a staff account and an active unit';
  END IF;
  INSERT INTO fx VALUES
    ('G1', v_g1::text), ('ADM', v_adm::text), ('UNIT', v_unit::text),
    ('A', v_a::text), ('B', v_b::text), ('OLD', v_old::text), ('FUT', v_future::text), ('DONE', v_done::text),
    ('D1', (t + 200)::text), ('D2', (t + 202)::text), ('E1', (t + 100)::text), ('E2', (t + 102)::text);

  -- A: paid request. B: unpaid rival. C: rival that already sent a reference.
  INSERT INTO public.reservations (id, unit_id, guest_id, source, check_in, check_out, num_guests, status, deposit_amount, payment_reference, payment_method, paid_at, manual_guest_name)
  VALUES (v_a, v_unit, v_g1, 'staysync', t + 200, t + 202, 1, 'pending', 899, '1111111111111', 'GCash', now(), NULL),
         (v_b, v_unit, v_g2, 'staysync', t + 201, t + 203, 1, 'pending', 899, NULL, NULL, NULL, NULL),
         (v_c, v_unit, v_g2, 'staysync', t + 200, t + 202, 1, 'pending', 899, '2222222222222', 'GCash', NULL, NULL),
         (v_old, v_unit, v_g1, 'staysync', t - 3, t - 2, 1, 'pending', 899, '3333333333333', 'GCash', now(), NULL),
         (v_future, v_unit, NULL, 'airbnb', t + 240, t + 242, 1, 'pending', NULL, NULL, NULL, NULL, 'x'),
         (v_done, v_unit, NULL, 'airbnb', t - 10, t - 8, 1, 'pending', NULL, NULL, NULL, NULL, 'x');
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_adm, 'role', 'authenticated')::text, true);
  UPDATE public.reservations SET status = 'confirmed' WHERE id IN (v_future, v_done);

  PERFORM pg_temp.chk('H1','confirm a request whose check-in has passed','authenticated','ADM',$q$SELECT public.confirm_reservation('{OLD}')$q$,'err:22023');
  PERFORM pg_temp.chk('H2','complete a stay that has not happened','authenticated','ADM',$q$SELECT public.staff_update_reservation_status('{FUT}','completed')$q$,'err:55000');
  PERFORM pg_temp.chk('H3','complete a finished stay','authenticated','ADM',$q$SELECT public.staff_update_reservation_status('{DONE}','completed')$q$,'ok');
  UPDATE public.reservations SET reference_submitted_at = now() - interval '1 hour' WHERE id = v_c;
  PERFORM pg_temp.chk('H9','confirm while an earlier reference is waiting','authenticated','ADM',$q$SELECT public.confirm_reservation('{A}')$q$,'err:55000');
  UPDATE public.reservations SET reference_submitted_at = now() + interval '1 hour' WHERE id = v_c;
  INSERT INTO acc (code, descr, who, got, expect, pass)
  SELECT 'H10', 'a reference stamps its arrival time', 'postgres', (reference_submitted_at IS NOT NULL)::text, 'true', reference_submitted_at IS NOT NULL
  FROM public.reservations WHERE id = v_a;
  PERFORM pg_temp.chk('H11','guest changes the reference after payment was recorded','authenticated','G1',$q$SELECT public.submit_deposit_reference('{A}','GCash','9999999999999')$q$,'err:42501');
  UPDATE public.reservations SET paid_at = NULL WHERE id = v_old;
  PERFORM pg_temp.chk('H12','guest sends a reference after check-in passed','authenticated','G1',$q$SELECT public.submit_deposit_reference('{OLD}','GCash','9999999999999')$q$,'err:22023');
  PERFORM pg_temp.chk('H4','confirm the paid request','authenticated','ADM',$q$SELECT public.confirm_reservation('{A}')$q$,'ok');
  INSERT INTO acc (code, descr, who, got, expect, pass)
  SELECT 'H5', 'unpaid rival is rejected', 'postgres', status::text, 'rejected', status = 'rejected' FROM public.reservations WHERE id = v_b;
  INSERT INTO acc (code, descr, who, got, expect, pass)
  SELECT 'H6', 'rival with a reference stays pending', 'postgres', status::text, 'pending', status = 'pending' FROM public.reservations WHERE id = v_c;
  PERFORM pg_temp.chk('H7','guest first request','authenticated','G1',$q$SELECT public.create_reservation_request('{UNIT}','{E1}','{E2}',1,p_terms_version=>'test')$q$,'ok');
  PERFORM pg_temp.chk('H8','same guest, same dates again','authenticated','G1',$q$SELECT public.create_reservation_request('{UNIT}','{E1}','{E2}',1,p_terms_version=>'test')$q$,'err:23505');
END;
$run$;

SELECT code, descr, who, got, expect, pass FROM acc ORDER BY n;

ROLLBACK;
