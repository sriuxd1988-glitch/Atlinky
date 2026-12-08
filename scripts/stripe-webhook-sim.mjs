// Sends a Stripe-signed subscription event to the local API, without calling Stripe.
// Usage: node scripts/stripe-webhook-sim.mjs <customerId> <status> [month|year] [cancelAtPeriodEnd]
// Requires STRIPE_WEBHOOK_SECRET (same value the API uses) in the environment.
import { createRequire } from "node:module";

// Load the Stripe SDK that the API uses, so the signature format matches exactly.
const require = createRequire(new URL("../apps/api/package.json", import.meta.url));
const Stripe = require("stripe");

const [customer, status, interval = "month", cancel = "false"] = process.argv.slice(2);
const secret = process.env.STRIPE_WEBHOOK_SECRET;
const api = process.env.API_URL ?? "http://localhost:4000";
if (!customer || !status || !secret) {
  console.error(
    "Usage: STRIPE_WEBHOOK_SECRET=... node scripts/stripe-webhook-sim.mjs <customerId> <status> [month|year] [true|false]",
  );
  process.exit(1);
}

const price =
  interval === "year" ? process.env.STRIPE_PRICE_PRO_YEARLY : process.env.STRIPE_PRICE_PRO_MONTHLY;
const event = {
  id: `evt_sim_${Date.now()}`,
  object: "event",
  type: status === "canceled" ? "customer.subscription.deleted" : "customer.subscription.updated",
  data: {
    object: {
      id: "sub_sim_1",
      object: "subscription",
      customer,
      status,
      cancel_at_period_end: cancel === "true",
      metadata: {},
      items: {
        data: [
          {
            current_period_end: Math.floor(Date.now() / 1000) + 30 * 86400,
            price: { id: price, recurring: { interval } },
          },
        ],
      },
    },
  },
};
const payload = JSON.stringify(event);
const header = Stripe.webhooks.generateTestHeaderString({ payload, secret });
const res = await fetch(`${api}/billing/webhook`, {
  method: "POST",
  headers: { "Content-Type": "application/json", "Stripe-Signature": header },
  body: payload,
});
console.log(res.status, await res.text());
