-- Restrict booking_rules and payment_details updates to super_admin only.
-- Reads remain unchanged (public/authenticated as previously configured).

DROP POLICY IF EXISTS rules_update_admin ON public.booking_rules;
DROP POLICY IF EXISTS rules_update_super_admin ON public.booking_rules;
CREATE POLICY rules_update_super_admin ON public.booking_rules
  FOR UPDATE TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS payment_details_update_admin ON public.payment_details;
DROP POLICY IF EXISTS payment_details_update_super_admin ON public.payment_details;
CREATE POLICY payment_details_update_super_admin ON public.payment_details
  FOR UPDATE TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());
