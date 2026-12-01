-- Advisor cleanup. No behavior change for any role.
--
-- 1. close_reservations_on_guest_deactivation() is a trigger function. Triggers
--    do not check EXECUTE when they fire, so no API role needs it. Revoke it.
--    (expire_stale_requests() is NOT revoked: admins call it, and it already
--    rejects non-admins with 42501; see exploit check 36a.)
-- 2. inquiries_insert_owner_or_staff: 20261115050000 recreated it with a bare
--    auth.uid(), undoing 20261112044441. Wrap it in (select ...) again.
-- 3. profiles had three permissive UPDATE policies for authenticated. Merge them
--    into one. Postgres ORs permissive USING and WITH CHECK expressions
--    separately, so the OR of each is equivalent. The
--    prevent_profile_privilege_escalation trigger still guards role/is_active.

REVOKE ALL ON FUNCTION public.close_reservations_on_guest_deactivation()
  FROM PUBLIC, anon, authenticated;

ALTER POLICY inquiries_insert_owner_or_staff ON public.inquiries
  WITH CHECK (
    (guest_id = (SELECT auth.uid()) AND public.is_active_guest())
    OR public.is_admin()
  );

DROP POLICY profiles_update_own ON public.profiles;
DROP POLICY profiles_update_staff_guests ON public.profiles;
DROP POLICY profiles_update_super_admin ON public.profiles;

CREATE POLICY profiles_update ON public.profiles
  FOR UPDATE TO authenticated
  USING (
    id = (SELECT auth.uid())
    OR (public.is_staff() AND role = 'guest'::public.user_role)
    OR public.is_super_admin()
  )
  WITH CHECK (
    id = (SELECT auth.uid())
    OR role = 'guest'::public.user_role
    OR public.is_super_admin()
  );
