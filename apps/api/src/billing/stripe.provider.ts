import Stripe from "stripe";

export const STRIPE = "STRIPE";

// Returns null when STRIPE_SECRET_KEY is not set, so billing reports "not configured"
// instead of failing at startup.
export function createStripe(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY;
  return key ? new Stripe(key) : null;
}

export type BillingInterval = "month" | "year";

export function priceIdFor(interval: BillingInterval): string | undefined {
  return interval === "month"
    ? process.env.STRIPE_PRICE_PRO_MONTHLY
    : process.env.STRIPE_PRICE_PRO_YEARLY;
}

export function configuredProPriceIds(): string[] {
  return [process.env.STRIPE_PRICE_PRO_MONTHLY, process.env.STRIPE_PRICE_PRO_YEARLY].filter(
    (v): v is string => Boolean(v),
  );
}
