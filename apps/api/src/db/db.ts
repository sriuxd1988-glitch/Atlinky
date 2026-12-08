import { Pool } from "pg";

export const PG_POOL = "PG_POOL";

export function createPool(connectionString = process.env.DATABASE_URL): Pool {
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set. Copy .env.example to .env first.");
  }
  return new Pool({ connectionString, max: 10 });
}
