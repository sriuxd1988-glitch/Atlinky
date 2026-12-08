import { createPool } from "./db";
import { runMigrations } from "./migrate";

const pool = createPool();
runMigrations(pool)
  .then((applied) => {
    console.log(applied.length ? `Applied: ${applied.join(", ")}` : "Database is up to date.");
  })
  .catch((err) => {
    console.error("Migration failed:", err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
