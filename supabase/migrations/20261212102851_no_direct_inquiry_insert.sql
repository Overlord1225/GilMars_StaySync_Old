-- Inquiries are created only by submit_inquiry, which checks length, unit, dates
-- and account. A direct insert skipped all of those checks.

DROP POLICY IF EXISTS inquiries_insert_owner_or_staff ON public.inquiries;

REVOKE INSERT ON public.inquiries FROM authenticated;
