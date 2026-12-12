-- Check for migration email_greeting_for_returning_guest. BEGIN ... ROLLBACK:
-- nothing is kept. A failed step raises "FAILED: ..."; success returns one row,
-- 'email greeting check passed'. Needs an active guest, admin and unit.

BEGIN;

DO $run$
DECLARE
  t date := public.manila_today() + 300;
  v_guest uuid;
  v_admin uuid;
  v_unit uuid;
  v_id uuid := gen_random_uuid();
BEGIN
  SELECT id INTO v_guest FROM public.profiles WHERE role = 'guest' AND is_active ORDER BY created_at LIMIT 1;
  SELECT id INTO v_admin FROM public.profiles WHERE role IN ('admin', 'super_admin') AND is_active LIMIT 1;
  SELECT id INTO v_unit FROM public.units WHERE is_active ORDER BY name DESC LIMIT 1;
  IF v_guest IS NULL OR v_admin IS NULL OR v_unit IS NULL THEN
    RAISE EXCEPTION 'Missing fixture: need a guest, an admin and an active unit';
  END IF;
  UPDATE public.profiles SET full_name = 'Former guest' WHERE id = v_guest;
  INSERT INTO public.reservations (id, unit_id, guest_id, source, check_in, check_out, num_guests, status, deposit_amount, payment_reference, payment_method, paid_at)
  VALUES (v_id, v_unit, v_guest, 'staysync', t, t + 1, 1, 'pending', 899, '1111111111111', 'GCash', now());
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  UPDATE public.reservations SET status = 'confirmed' WHERE id = v_id;
  IF public.confirmation_email_data(v_id) ->> 'name' <> 'Guest' THEN
    RAISE EXCEPTION 'FAILED: the email still greets a purged name';
  END IF;
END;
$run$;

SELECT 'email greeting check passed' AS result;

ROLLBACK;
