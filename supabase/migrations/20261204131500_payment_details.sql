-- GilMars's receiving accounts, shown to signed-in guests who are paying. Entered
-- by the owner in the app, so they are never kept in the code repository.

CREATE TABLE public.payment_details (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  gcash_name text NOT NULL DEFAULT '' CHECK (length(gcash_name) <= 100),
  gcash_number text NOT NULL DEFAULT '' CHECK (length(gcash_number) <= 30),
  gcash_qr text CHECK (gcash_qr IS NULL OR (gcash_qr ~ '^data:image/(png|jpeg|webp);base64,' AND length(gcash_qr) <= 500000)),
  bank_name text NOT NULL DEFAULT '' CHECK (length(bank_name) <= 100),
  bank_account_name text NOT NULL DEFAULT '' CHECK (length(bank_account_name) <= 100),
  bank_account_number text NOT NULL DEFAULT '' CHECK (length(bank_account_number) <= 40),
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.payment_details (id) VALUES (true);

ALTER TABLE public.payment_details ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.payment_details FROM anon, authenticated;
GRANT SELECT, UPDATE ON public.payment_details TO authenticated;
CREATE POLICY payment_details_select_guest_or_admin
  ON public.payment_details FOR SELECT TO authenticated
  USING (public.is_active_guest() OR public.is_admin());
CREATE POLICY payment_details_update_admin
  ON public.payment_details FOR UPDATE TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());
