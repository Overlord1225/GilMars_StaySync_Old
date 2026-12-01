-- The owner (super_admin) is also a special admin: every operational power an
-- admin has (reservations, deposits, units, keywords, booking rules, notes,
-- reply templates, date blocks) now also applies to super_admin, on top of the
-- super-admin-only account management, dashboard and audit log.
-- Supersedes 0016, which excluded super_admin from is_admin().
-- All RLS policies and RPCs that call is_admin() pick this up; no other change.

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.role IN ('admin', 'super_admin')
      AND p.is_active
  );
$$;
