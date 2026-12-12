-- Checks for migration purge_returning_guests. BEGIN ... ROLLBACK: nothing is
-- kept, including what the purge clears. A failed step raises "FAILED: ...";
-- success returns one row, 'purge checks passed'. Needs an active unit and a
-- guest with no stay in the last 30 days or later.

BEGIN;

DO $run$
DECLARE
  t date := public.manila_today();
  v_guest uuid;
  v_unit uuid;
  v_res uuid := gen_random_uuid();
  v_old uuid := gen_random_uuid();
  v_new uuid := gen_random_uuid();
BEGIN
  SELECT p.id INTO v_guest FROM public.profiles AS p
  WHERE p.role = 'guest' AND NOT EXISTS (
    SELECT 1 FROM public.reservations AS r WHERE r.guest_id = p.id AND r.check_out > t - 30)
  LIMIT 1;
  SELECT id INTO v_unit FROM public.units WHERE is_active ORDER BY name LIMIT 1;
  IF v_guest IS NULL OR v_unit IS NULL THEN
    RAISE EXCEPTION 'Missing fixture: need a guest without recent stays and an active unit';
  END IF;

  INSERT INTO public.reservations (id, unit_id, guest_id, source, check_in, check_out, num_guests, status, notes)
  VALUES (v_res, v_unit, v_guest, 'staysync', t - 42, t - 40, 1, 'cancelled', 'old note');
  INSERT INTO public.inquiries (id, guest_id, message) VALUES (v_old, v_guest, 'old question'), (v_new, v_guest, 'new question');
  INSERT INTO public.guest_preferences (guest_id, arrival_note)
  VALUES (v_guest, 'old arrival note')
  ON CONFLICT (guest_id) DO UPDATE SET arrival_note = EXCLUDED.arrival_note;

  -- Backdate, and give the guest the name an earlier purge left behind.
  ALTER TABLE public.profiles DISABLE TRIGGER USER;
  ALTER TABLE public.inquiries DISABLE TRIGGER USER;
  UPDATE public.profiles SET full_name = 'Former guest' WHERE id = v_guest;
  UPDATE public.inquiries SET created_at = now() - interval '45 days', updated_at = now() - interval '45 days' WHERE id = v_old;
  UPDATE public.guest_preferences SET updated_at = now() - interval '45 days' WHERE guest_id = v_guest;
  ALTER TABLE public.profiles ENABLE TRIGGER USER;
  ALTER TABLE public.inquiries ENABLE TRIGGER USER;

  PERFORM public.purge_guest_personal_data();

  IF (SELECT notes FROM public.reservations WHERE id = v_res) IS NOT NULL THEN
    RAISE EXCEPTION 'FAILED: a returning guest kept an old reservation note';
  END IF;
  IF (SELECT message FROM public.inquiries WHERE id = v_old) <> '[removed]' THEN
    RAISE EXCEPTION 'FAILED: an old inquiry was kept';
  END IF;
  IF (SELECT message FROM public.inquiries WHERE id = v_new) <> 'new question' THEN
    RAISE EXCEPTION 'FAILED: an inquiry from today was cleared';
  END IF;
  IF (SELECT arrival_note FROM public.guest_preferences WHERE guest_id = v_guest) IS NOT NULL THEN
    RAISE EXCEPTION 'FAILED: an old arrival note was kept';
  END IF;
END;
$run$;

SELECT 'purge checks passed' AS result;

ROLLBACK;
