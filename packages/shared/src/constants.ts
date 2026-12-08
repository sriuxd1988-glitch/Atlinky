export const APP_NAME = "Atlinky";

export const SESSION_COOKIE = "atlinky_session";

export interface Plan {
  id: string;
  name: string;
  monthlyLinkLimit: number | null; // null means unlimited
  historyDays: number;
}

// Plan limits. Free is capped; Pro is unlimited. Prices live in Stripe.
export const PLANS: Record<"free" | "pro", Plan> = {
  free: { id: "free", name: "Free", monthlyLinkLimit: 25, historyDays: 7 },
  pro: { id: "pro", name: "Pro", monthlyLinkLimit: null, historyDays: 365 },
};

export function planById(id: string): Plan {
  return id === "pro" ? PLANS.pro : PLANS.free;
}

export const SLUG_RULES = {
  minLength: 3,
  maxLength: 30,
  pattern: /^[a-z0-9][a-z0-9-_]*[a-z0-9]$/,
};

// Paths that can never be used as a custom back-half.
export const RESERVED_SLUGS = new Set([
  "api",
  "admin",
  "dashboard",
  "login",
  "signup",
  "logout",
  "pricing",
  "features",
  "docs",
  "reset-password",
  "verify-email",
  "forgot-password",
  "r",
  "static",
  "_next",
  "favicon",
  "robots",
  "sitemap",
]);

export interface HealthStatus {
  status: "ok" | "error";
  service: string;
  time: string;
}
