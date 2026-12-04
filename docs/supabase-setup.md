# Supabase Setup

## Project creation

1. Create a new Supabase project in the dashboard.
2. Copy the project ref and run: `npx supabase link --project-ref <REF>`
3. Run migrations: `npx supabase db push`
4. Run required seed: `npx supabase db execute --file supabase/seed-required.sql` (or via SQL editor)
5. Optional dev seed: `npx supabase db execute --file supabase/seed-dev.sql` (never on production)

## .env values

- VITE_SUPABASE_URL=https://<ref>.supabase.co
- VITE_SUPABASE_ANON_KEY=<anon key>

## Bucket setup

- Bucket `unit-images` is created by migration 0003 with RLS policies. Ensure it is public if needed.

## Auth settings and Google OAuth redirect URIs

- Enable Email provider.
- Enable Google provider; set client id/secret in dashboard.
- Redirect URIs: http://localhost:5173/auth/callback and https://<site>/auth/callback in both Google Cloud Console and Supabase.
- Leaked password protection (HaveIBeenPwned check) needs the Pro plan. On the Free plan the security advisor keeps warning `auth_leaked_password_protection`. This is an accepted risk. The client enforces a minimum password length of 11 (`PASSWORD_MIN_LENGTH`). Turn the setting on under Authentication → Providers → Email if the project moves to Pro.

## Email / SMTP (Resend)

- Provider: Resend (smtp.resend.com, port 587, user `resend`).
- Auth email uses `onboarding@resend.dev` as sender until a custom domain is verified; production sending requires a verified domain with SPF/DKIM/DMARC records.
- Set `RESEND_API_KEY` in your local `.env` (for `supabase start`) and in the Supabase Dashboard → Authentication → SMTP Settings (password field).
- Never commit `RESEND_API_KEY` to git.

## Promote first super admin

- After first user signs up, update profiles set role='super_admin', is_active=true where email=... via SQL editor.

## Table grants

- Migration `restrict_excess_access` removes the default privileges that new `public` tables used to give `anon` and `authenticated`. Every new table needs explicit `GRANT`s next to its RLS policies, or the app gets `42501` even when the policy is right.
- The default-privilege change only covers tables created by the migration role (`postgres`). Tables created in the dashboard run as `supabase_admin` and still get the old grants: create tables through migrations, or revoke by hand.

## Restore drill

Run this once before launch and after any big schema change, using a throwaway project (never the live one):

1. Run `scripts/backup.sh` against the live project and keep the newest file in `backups/`.
2. Create a temporary Supabase project, link it, and run `npx supabase db push`, then `seed-required.sql`.
3. Restore the backup into it and sign in as an admin. Open Reservations, Calendar and Inquiries and compare the counts with the live project.
4. Delete the temporary project and note the date and result of the drill here.

## Recover from deleted project

- Create new project, link, push migrations, run seed-required, restore data from backup (backups/), update .env, redeploy.

## Online payment (PayMongo, test mode)

1. Create a PayMongo account and enable GCash and card.
2. Deploy `create-checkout` and `paymongo-webhook`.
3. In PayMongo, add a webhook for `checkout_session.payment.paid` at `https://<project-ref>.supabase.co/functions/v1/paymongo-webhook`.
4. In Supabase, add the Function secrets `PAYMONGO_SECRET_KEY` (a `sk_test_` key), `PAYMONGO_WEBHOOK_SECRET` (from the webhook) and `SITE_URL` (the site address, no trailing slash). Never put these in the repository or in `VITE_` variables.
