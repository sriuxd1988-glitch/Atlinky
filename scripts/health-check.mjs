// Phase 0 health check: confirms Postgres and Redis containers are healthy.
import { execSync } from "node:child_process";

const services = ["atlinky-postgres", "atlinky-redis"];
let failed = false;

for (const name of services) {
  try {
    const status = execSync(`docker inspect --format '{{.State.Health.Status}}' ${name}`, {
      encoding: "utf8",
    }).trim();
    const ok = status === "healthy";
    console.log(`${ok ? "OK  " : "FAIL"} ${name}: ${status}`);
    if (!ok) failed = true;
  } catch {
    console.log(`FAIL ${name}: container not found or Docker not running`);
    failed = true;
  }
}

process.exit(failed ? 1 : 0);
