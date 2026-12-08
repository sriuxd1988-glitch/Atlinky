// Load the project .env (DATABASE_URL etc.) when tests run outside the shell environment.
import { existsSync } from "node:fs";
import { join } from "node:path";

const envFile = join(__dirname, "..", "..", "..", ".env");
if (!process.env.DATABASE_URL && existsSync(envFile)) {
  process.loadEnvFile(envFile);
}
