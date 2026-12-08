// Shared between global setup, teardown and tests. Values come from setup via environment.
export const PASSWORD = "e2e-correct-horse-1";

export function runId(): string {
  return process.env.E2E_RUN ?? "local";
}

export function accounts() {
  return {
    owner: process.env.E2E_OWNER_EMAIL ?? "",
    admin: process.env.E2E_ADMIN_EMAIL ?? "",
    liveSlug: process.env.E2E_LIVE_SLUG ?? "",
  };
}
