import path from "node:path";
import { Pool } from "pg";

// Removes the accounts and links this run created. Cascades remove their sessions and clicks.
export default async function globalTeardown() {
  process.loadEnvFile(path.join(__dirname, "../../.env"));
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    await pool.query("DELETE FROM users WHERE email LIKE 'e2e-%@example.com'");
  } finally {
    await pool.end();
  }
}
