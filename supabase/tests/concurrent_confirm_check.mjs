// Concurrency check for the double-booking guard (paper section 3.2).
//
// accuracy_db_check.sql runs inside one rolled-back transaction, so it cannot show two
// staff confirming at the same moment. This script uses two separate database sessions:
//
//   1. Create a throwaway unit (active, so visible on the site during the run) and two overlapping PENDING Airbnb reservations.
//   2. Session A and session B each BEGIN and act as an admin.
//   3. A calls confirm_reservation(r1) and keeps its transaction open.
//   4. B calls confirm_reservation(r2). It must block on A (the per-unit advisory lock).
//   5. A commits. B must then fail, because r1 is now confirmed and overlaps r2.
//   6. Exactly one reservation on the unit is confirmed.
//
// Unlike the SQL checks, this COMMITS rows, so it deletes the throwaway unit and its
// reservations in a finally block. It touches only that unit. Run it as the postgres role.
//
//   DATABASE_URL=postgresql://postgres:<password>@<host>:5432/postgres npm run test:db-concurrency
//
// Use the direct or session-pooler connection (port 5432), not the transaction pooler.
import { randomUUID } from "node:crypto";
import pg from "pg";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error(
    "Set DATABASE_URL (postgres role, direct or session-pooler connection).",
  );
  process.exit(2);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const results = [];
const check = (label, pass, detail = "") => {
  results.push(pass);
  console.log(
    `${pass ? "PASS" : "FAIL"}  ${label}${detail ? ` (${detail})` : ""}`,
  );
};

const setup = new pg.Client({ connectionString: url });
const a = new pg.Client({ connectionString: url });
const b = new pg.Client({ connectionString: url });

const unitId = randomUUID();
const r1 = randomUUID();
const r2 = randomUUID();
let unitCreated = false;

async function actAsAdmin(client, adminId) {
  await client.query("BEGIN");
  await client.query("SELECT set_config('request.jwt.claims', $1, true)", [
    JSON.stringify({ sub: adminId, role: "authenticated" }),
  ]);
}

try {
  await Promise.all([setup.connect(), a.connect(), b.connect()]);

  const admin = await setup.query(
    `SELECT id FROM public.profiles
     WHERE role = 'admin' AND is_active = true
     ORDER BY created_at NULLS LAST LIMIT 1`,
  );
  if (admin.rowCount === 0)
    throw new Error(
      "No active admin profile found (confirm_reservation rejects super_admin)",
    );
  const adminId = admin.rows[0].id;

  await setup.query(
    `INSERT INTO public.units (id, name, description, capacity, price_per_night, amenities, image_urls, is_active)
     VALUES ($1, 'CONCURRENCY CHECK UNIT (deleted after run)', 'Throwaway unit', 4, 1, ARRAY[]::text[], ARRAY[]::text[], true)`,
    [unitId],
  );
  unitCreated = true;
  await setup.query(
    `INSERT INTO public.reservations (id, unit_id, manual_guest_name, source, check_in, check_out, num_guests, status)
     VALUES ($2, $1, 'concurrency check A', 'airbnb', DATE '2027-03-10', DATE '2027-03-13', 1, 'pending'),
            ($3, $1, 'concurrency check B', 'airbnb', DATE '2027-03-11', DATE '2027-03-14', 1, 'pending')`,
    [unitId, r1, r2],
  );

  await actAsAdmin(a, adminId);
  await actAsAdmin(b, adminId);
  const pidB = (await b.query("SELECT pg_backend_pid() AS pid")).rows[0].pid;

  const first = await a.query(
    "SELECT (public.confirm_reservation($1)).status AS status",
    [r1],
  );
  check(
    "session A confirms the first reservation",
    first.rows[0].status === "confirmed",
  );

  // B starts now and must wait for A's per-unit lock; do not await it yet.
  const second = b
    .query("SELECT (public.confirm_reservation($1)).status AS status", [r2])
    .then((res) => ({ ok: true, status: res.rows[0].status }))
    .catch((err) => ({ ok: false, code: err.code, message: err.message }));

  let waiting = false;
  for (let i = 0; i < 50 && !waiting; i += 1) {
    const w = await setup.query(
      "SELECT wait_event_type FROM pg_stat_activity WHERE pid = $1",
      [pidB],
    );
    waiting = w.rows[0]?.wait_event_type === "Lock";
    if (!waiting) await sleep(100);
  }
  check("session B blocks while session A is still open", waiting);

  await a.query("COMMIT");
  const outcome = await second;
  check(
    "session B is rejected after session A commits",
    outcome.ok === false,
    outcome.ok
      ? `unexpected status ${outcome.status}`
      : `${outcome.code}: ${outcome.message}`,
  );
  await b.query("ROLLBACK");

  const confirmed = await setup.query(
    `SELECT count(*)::int AS n FROM public.reservations
     WHERE unit_id = $1 AND status = 'confirmed'`,
    [unitId],
  );
  check(
    "exactly one confirmed reservation on the unit",
    confirmed.rows[0].n === 1,
    `${confirmed.rows[0].n}`,
  );
} catch (err) {
  check("script ran without an unexpected error", false, err.message);
} finally {
  for (const client of [a, b]) await client.query("ROLLBACK").catch(() => {});
  if (unitCreated) {
    await setup
      .query("DELETE FROM public.reservations WHERE unit_id = $1", [unitId])
      .catch((e) => {
        console.error(
          `CLEANUP FAILED for reservations of unit ${unitId}: ${e.message}`,
        );
      });
    await setup
      .query("DELETE FROM public.units WHERE id = $1", [unitId])
      .catch((e) => {
        console.error(`CLEANUP FAILED for unit ${unitId}: ${e.message}`);
      });
  }
  await Promise.all([setup.end(), a.end(), b.end()]).catch(() => {});
}

const passed = results.filter(Boolean).length;
console.log(`\n${passed} of ${results.length} checks passed`);
process.exit(passed === results.length && results.length > 0 ? 0 : 1);
