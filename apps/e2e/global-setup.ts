import path from "node:path";
import { Pool } from "pg";
import Redis from "ioredis";
import { PASSWORD, runId } from "./e2e-data";

// Creates verified accounts straight in the database, so the signup rate limit is not used up.
// Clears rate-limit counters so repeated runs do not trip the login or report limits.
export default async function globalSetup() {
  process.loadEnvFile(path.join(__dirname, "../../.env"));
  const run = runId() === "local" ? Date.now().toString(36) : runId();
  process.env.E2E_RUN = run;

  // The compiled API is CommonJS, so it is loaded with require. Same code the server uses.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { hashPassword } = require("../api/dist/common/crypto");
  const passwordHash: string = await hashPassword(PASSWORD);

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const redis = new Redis(process.env.REDIS_URL!);
  try {
    const keys = await redis.keys("atlinky:rl:*");
    if (keys.length) await redis.del(...keys);

    const owner = `e2e-owner-${run}@example.com`;
    const admin = `e2e-admin-${run}@example.com`;
    const ownerRow = await pool.query<{ id: string }>(
      `INSERT INTO users (email, password_hash, email_verified_at)
       VALUES ($1, $2, now()) RETURNING id`,
      [owner, passwordHash],
    );
    await pool.query(
      `INSERT INTO users (email, password_hash, email_verified_at, role)
       VALUES ($1, $2, now(), 'admin')`,
      [admin, passwordHash],
    );

    const liveSlug = `e2e-live-${run}`;
    await pool.query(
      "INSERT INTO links (user_id, slug, target_url) VALUES ($1, $2, 'https://example.com/live')",
      [ownerRow.rows[0].id, liveSlug],
    );

    process.env.E2E_OWNER_EMAIL = owner;
    process.env.E2E_ADMIN_EMAIL = admin;
    process.env.E2E_LIVE_SLUG = liveSlug;
  } finally {
    await pool.end();
    redis.disconnect();
  }
}
