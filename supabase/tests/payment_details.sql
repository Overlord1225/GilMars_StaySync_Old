-- Who may read and change the receiving accounts. Runs inside BEGIN ... ROLLBACK.
-- Success returns one row, 'payment details passed'.
-- Needs an active guest and an active admin or super admin.

BEGIN;

CREATE TEMP TABLE fixture ON COMMIT DROP AS
SELECT
  (SELECT id FROM public.profiles WHERE role = 'guest' AND is_active LIMIT 1) AS guest,
  (SELECT id FROM public.profiles WHERE role IN ('admin', 'super_admin') AND is_active LIMIT 1) AS admin;
GRANT SELECT ON fixture TO authenticated;

SELECT set_config('request.jwt.claims', json_build_object('sub', guest, 'role', 'authenticated')::text, true) FROM fixture;
SET LOCAL ROLE authenticated;
DO $run$
DECLARE
  v_count integer;
BEGIN
  IF (SELECT count(*) FROM public.payment_details) <> 1 THEN
    RAISE EXCEPTION 'FAILED: guest cannot read the accounts';
  END IF;
  UPDATE public.payment_details SET gcash_number = 'attacker';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAILED: guest changed the accounts';
  END IF;
END;
$run$;
RESET ROLE;

SELECT set_config('request.jwt.claims', json_build_object('sub', admin, 'role', 'authenticated')::text, true) FROM fixture;
SET LOCAL ROLE authenticated;
DO $run$
BEGIN
  UPDATE public.payment_details SET gcash_number = '09000000000';
  IF (SELECT gcash_number FROM public.payment_details) <> '09000000000' THEN
    RAISE EXCEPTION 'FAILED: admin could not change the accounts';
  END IF;
  BEGIN
    UPDATE public.payment_details SET gcash_qr = 'https://example.com/x.png';
    RAISE EXCEPTION 'FAILED: a link was accepted as the QR image';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
END;
$run$;
RESET ROLE;

SELECT set_config('request.jwt.claims', '', true);
SET LOCAL ROLE anon;
DO $run$
BEGIN
  BEGIN
    PERFORM 1 FROM public.payment_details;
    RAISE EXCEPTION 'FAILED: anon read the accounts';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$run$;
RESET ROLE;

SELECT 'payment details passed' AS result;

ROLLBACK;
