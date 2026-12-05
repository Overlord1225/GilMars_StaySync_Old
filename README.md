# StaySync

StaySync is a web reservation and inquiry-management system for GilMars Airbnb and a Software Engineering 2 capstone project at Our Lady of Fatima University.

The app uses React, TypeScript, Vite, Tailwind CSS, and Supabase. Supabase provides authentication, PostgreSQL, Row Level Security (RLS), Storage, and an Edge Function. The browser uses only the Supabase project URL and public client key. Never put a service-role key in frontend code or Vite environment variables.

## Requirements

- Node.js 22 or newer
- npm
- A Supabase project configured with this repository's database schema and migrations

## Run locally

1. Install dependencies:

   ```sh
   npm ci
   ```

2. Copy `.env.example` to `.env` and set the public project credentials:

   ```dotenv
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_ANON_KEY=your-supabase-public-key
   ```

   In PowerShell, use `Copy-Item .env.example .env`.

3. Start the development server:

   ```sh
   npm run dev
   ```

Open the local URL printed by Vite. The app needs valid Supabase credentials.

## Useful commands

| Command                | Purpose                                              |
| ---------------------- | ---------------------------------------------------- |
| `npm run dev`          | Start the development server.                        |
| `npm run build`        | Type-check and create a production build in `dist/`. |
| `npm run preview`      | Preview the production build locally.                |
| `npm run typecheck`    | Type-check without emitting.                         |
| `npm run lint`         | Run Oxlint.                                          |
| `npm test`             | Run the Vitest suite.                                |
| `npm run format:check` | Check Prettier formatting (also run in CI).          |

## Routes and roles

Public routes: `/` (landing), `/login`, `/register`, `/forgot-password`, `/reset-password`, `/units`, `/units/:id`, and `/help`.

Each role stays in its own area. Guest routes (`/reservations/request/:id`, `/my-bookings`, `/my-inquiries`, `/inquire`, `/account`) are guest-only.

Admin (staff) routes under `/admin`: dashboard, `reservations` (with the room calendar), `inquiries`, `units`, `guests`, `booking-rules`, `account`.

Super-admin (owner) routes under `/super`: dashboard (reservation, inquiry and unit charts), `accounts` (guest and admin accounts in tabs), `account`. The owner is also a special admin: super admins manage accounts and can also use every admin page (`/admin/*`) and change reservations, units and rules.

Staff account creation uses `supabase/functions/create-staff`. It checks that the caller is an active super admin, validates input, and uses a service-role key stored in Supabase Function secrets only.

## Database, seed data, and verification

Migrations are in `supabase/migrations/`: `0000`-`0017`, then timestamped files (`20261104100624` onward). Local filenames and versions match the remote history; check it before applying and do not rerun migrations solely because the files exist locally. Create new ones with `supabase migration new <name>`.

The read-only preflight is `supabase/verify_assumptions.sql`. Checks shared on 2026-10-20 confirmed the expected columns, staff helper functions, auth profile trigger, the checked policies for profiles/reservations/inquiries, and no existing overlapping confirmed reservations. The Storage bucket/policies and complete app workflows still need verification on a non-production project.

`supabase/seed.sql` contains illustrative sample units, inquiry keywords, and 52 labeled test inquiries. The sample units have empty photo URL arrays. Review seed data and use it only in development or test databases.

Manual security and workflow scenarios are in `supabase/tests/exploit_checks.md`. Run write scenarios only inside a transaction that is rolled back (BEGIN ... ROLLBACK); some scenarios attempt unauthorized writes or modify reservations.

## Security notes

- Authorization lives in RLS and RPCs; client checks are UX only.
- Unit photos: JPEG, PNG or WebP, max 5 MB (client check plus bucket limits from `0017`).
- `vercel.json` sets `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` and HSTS.
- `npm audit` reports no known vulnerabilities.

## Remaining work and limitations

- Admins can file inquiries on a guest's behalf, and deactivated guests can still insert inquiries or cancel reservations directly; RPCs enforce `is_active`, table policies do not.
- `create-staff` allows any origin (CORS `*`); it relies on a bearer token, not cookies.
- No Content-Security-Policy yet; other security headers are set in `vercel.json`.
- The only app email is the booking confirmation. Other booking status changes send no email or SMS. Staff get in-app notifications; guests do not.
- Removing a photo from a stay unlinks its URL but does not delete the Storage object.
- Keyword matching can misclassify typos or ambiguous messages. It is rule-based and does not use machine learning or NLP. Keywords are maintained in the database; the app has no screen for them.
- Payments are made outside the app by GCash QR or bank transfer; staff verify the reference number. The app does not process payments.
- Airbnb reservations are entered manually; Airbnb calendar sync is not implemented.
- Multi-property support and refund tracking are out of scope.
