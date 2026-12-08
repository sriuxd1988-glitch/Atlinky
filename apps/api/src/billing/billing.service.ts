import { HttpStatus, Inject, Injectable, Logger } from "@nestjs/common";
import type { Pool } from "pg";
import type Stripe from "stripe";
import { PG_POOL } from "../db/db";
import { ApiError } from "../common/errors";
import type { PublicUser } from "../auth/auth.types";
import { STRIPE, configuredProPriceIds, priceIdFor, type BillingInterval } from "./stripe.provider";

// Subscription states that keep Pro access. past_due keeps access while Stripe retries payment.
const PRO_STATUSES = ["trialing", "active", "past_due"];

// The subset of a Stripe subscription object that we read. Kept loose on purpose so SDK
// type changes between API versions do not break the build.
interface SubscriptionLike {
  id: string;
  customer: string;
  status: string;
  cancel_at_period_end: boolean;
  current_period_end?: number;
  metadata?: Record<string, string>;
  items: {
    data: {
      current_period_end?: number;
      price: { id: string; recurring?: { interval: string } | null };
    }[];
  };
}

interface EventLike {
  id: string;
  type: string;
  data: { object: unknown };
}

@Injectable()
export class BillingService {
  private readonly logger = new Logger("Billing");

  constructor(
    @Inject(PG_POOL) private readonly db: Pool,
    @Inject(STRIPE) private readonly stripe: Stripe | null,
  ) {}

  private appUrl(): string {
    return process.env.APP_URL ?? "http://localhost:3000";
  }

  private requireStripe(): Stripe {
    if (!this.stripe) {
      throw new ApiError(
        HttpStatus.SERVICE_UNAVAILABLE,
        "billing_not_configured",
        "Billing is not set up yet.",
      );
    }
    return this.stripe;
  }

  async status(user: PublicUser) {
    const { rows: subs } = await this.db.query<{
      stripe_subscription_id: string;
      billing_interval: BillingInterval;
      status: string;
      current_period_end: Date | null;
      cancel_at_period_end: boolean;
    }>(
      `SELECT stripe_subscription_id, billing_interval, status, current_period_end, cancel_at_period_end
       FROM subscriptions WHERE user_id = $1 ORDER BY updated_at DESC LIMIT 1`,
      [user.id],
    );
    const sub = subs[0];
    return {
      plan: { id: user.plan.id, name: user.plan.name },
      billingConfigured: Boolean(this.stripe),
      subscription: sub
        ? {
            interval: sub.billing_interval,
            status: sub.status,
            currentPeriodEnd: sub.current_period_end?.toISOString() ?? null,
            cancelAtPeriodEnd: sub.cancel_at_period_end,
          }
        : null,
    };
  }

  async checkout(user: PublicUser, interval: BillingInterval): Promise<{ url: string }> {
    if (!user.emailVerified) {
      throw new ApiError(
        HttpStatus.FORBIDDEN,
        "email_not_verified",
        "Confirm your email address before upgrading.",
      );
    }
    const stripe = this.requireStripe();
    const price = priceIdFor(interval);
    if (!price) {
      throw new ApiError(
        HttpStatus.SERVICE_UNAVAILABLE,
        "billing_not_configured",
        "Pro prices are not set up yet.",
      );
    }
    if (user.plan.id === "pro") {
      throw new ApiError(
        HttpStatus.CONFLICT,
        "already_pro",
        "You already have Pro. Use Manage billing to change or cancel your plan.",
      );
    }

    try {
      const customerId = await this.ensureCustomer(user);
      const session = await stripe.checkout.sessions.create({
        mode: "subscription",
        customer: customerId,
        line_items: [{ price, quantity: 1 }],
        client_reference_id: user.id,
        metadata: { userId: user.id },
        subscription_data: { metadata: { userId: user.id } },
        success_url: `${this.appUrl()}/dashboard/billing?checkout=success`,
        cancel_url: `${this.appUrl()}/dashboard/billing?checkout=cancelled`,
      });
      if (!session.url) throw new Error("Checkout session has no URL");
      return { url: session.url };
    } catch (err) {
      if (err instanceof ApiError) throw err;
      this.logger.error(`checkout failed: ${(err as Error).message}`);
      throw new ApiError(
        HttpStatus.BAD_GATEWAY,
        "billing_error",
        "The payment provider could not start checkout. Try again.",
      );
    }
  }

  async portal(user: PublicUser): Promise<{ url: string }> {
    const stripe = this.requireStripe();
    const customerId = await this.customerIdFor(user.id);
    if (!customerId) {
      throw new ApiError(
        HttpStatus.BAD_REQUEST,
        "no_billing_account",
        "Subscribe to Pro first to manage billing.",
      );
    }
    try {
      const session = await stripe.billingPortal.sessions.create({
        customer: customerId,
        return_url: `${this.appUrl()}/dashboard/billing`,
      });
      return { url: session.url };
    } catch (err) {
      this.logger.error(`portal failed: ${(err as Error).message}`);
      throw new ApiError(
        HttpStatus.BAD_GATEWAY,
        "billing_error",
        "The payment provider could not open billing. Try again.",
      );
    }
  }

  // Verifies the Stripe signature, ignores events we have already processed, then applies the change.
  async handleWebhook(
    rawBody: Buffer | undefined,
    signature: string | undefined,
  ): Promise<{ duplicate: boolean }> {
    const stripe = this.requireStripe();
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!secret) {
      throw new ApiError(
        HttpStatus.SERVICE_UNAVAILABLE,
        "billing_not_configured",
        "Webhook secret is not set.",
      );
    }
    if (!rawBody || !signature) {
      throw new ApiError(HttpStatus.BAD_REQUEST, "invalid_signature", "Missing Stripe signature.");
    }

    let event: EventLike;
    try {
      event = stripe.webhooks.constructEvent(rawBody, signature, secret) as unknown as EventLike;
    } catch {
      throw new ApiError(
        HttpStatus.BAD_REQUEST,
        "invalid_signature",
        "Stripe signature check failed.",
      );
    }

    const { rowCount } = await this.db.query(
      "INSERT INTO stripe_events (id, type) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING",
      [event.id, event.type],
    );
    if (rowCount === 0) {
      return { duplicate: true };
    }

    try {
      await this.apply(event);
    } catch (err) {
      // Remove the marker so Stripe's retry is processed instead of skipped.
      await this.db.query("DELETE FROM stripe_events WHERE id = $1", [event.id]);
      throw err;
    }
    return { duplicate: false };
  }

  private async apply(event: EventLike): Promise<void> {
    switch (event.type) {
      case "checkout.session.completed":
        await this.linkCustomerFromCheckout(
          event.data.object as { customer?: string; client_reference_id?: string },
        );
        break;
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
        await this.syncSubscription(event.data.object as SubscriptionLike);
        break;
      default:
        break;
    }
  }

  private async linkCustomerFromCheckout(session: {
    customer?: string;
    client_reference_id?: string;
  }) {
    if (!session.customer || !session.client_reference_id) return;
    await this.db.query(
      "UPDATE users SET stripe_customer_id = $1 WHERE id = $2 AND stripe_customer_id IS NULL",
      [session.customer, session.client_reference_id],
    );
  }

  // Stores the subscription and recomputes the user's plan from all of their subscriptions.
  private async syncSubscription(sub: SubscriptionLike): Promise<void> {
    let user = await this.findUserByCustomer(sub.customer);
    if (!user && sub.metadata?.userId) {
      const { rows } = await this.db.query<{ id: string }>("SELECT id FROM users WHERE id = $1", [
        sub.metadata.userId,
      ]);
      if (rows[0]) {
        await this.db.query("UPDATE users SET stripe_customer_id = $1 WHERE id = $2", [
          sub.customer,
          rows[0].id,
        ]);
        user = rows[0];
      }
    }
    if (!user) {
      this.logger.warn(`subscription ${sub.id} has no matching user; ignored`);
      return;
    }

    const item = sub.items.data[0];
    const interval = item?.price.recurring?.interval;
    if (!item || (interval !== "month" && interval !== "year")) {
      this.logger.warn(`subscription ${sub.id} has no monthly or yearly price; ignored`);
      return;
    }
    const periodEnd = sub.current_period_end ?? item.current_period_end ?? null;

    await this.db.query(
      `INSERT INTO subscriptions (user_id, stripe_subscription_id, stripe_price_id, billing_interval, status, current_period_end, cancel_at_period_end, updated_at)
       VALUES ($1, $2, $3, $4, $5, to_timestamp($6), $7, now())
       ON CONFLICT (stripe_subscription_id) DO UPDATE SET
         stripe_price_id = EXCLUDED.stripe_price_id,
         billing_interval = EXCLUDED.billing_interval,
         status = EXCLUDED.status,
         current_period_end = EXCLUDED.current_period_end,
         cancel_at_period_end = EXCLUDED.cancel_at_period_end,
         updated_at = now()`,
      [user.id, sub.id, item.price.id, interval, sub.status, periodEnd, sub.cancel_at_period_end],
    );

    const knownPrices = configuredProPriceIds();
    if (knownPrices.length && !knownPrices.includes(item.price.id)) {
      this.logger.warn(
        `subscription ${sub.id} uses an unknown price ${item.price.id}; plan not changed`,
      );
      return;
    }

    const { rows } = await this.db.query<{ has_pro: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM subscriptions
         WHERE user_id = $1 AND status = ANY($2::text[]) AND stripe_price_id = ANY($3::text[])
       ) AS has_pro`,
      [user.id, PRO_STATUSES, knownPrices.length ? knownPrices : [item.price.id]],
    );
    const planId = rows[0].has_pro ? "pro" : "free";
    await this.db.query("UPDATE users SET plan_id = $1, updated_at = now() WHERE id = $2", [
      planId,
      user.id,
    ]);
  }

  private async findUserByCustomer(customerId: string): Promise<{ id: string } | null> {
    const { rows } = await this.db.query<{ id: string }>(
      "SELECT id FROM users WHERE stripe_customer_id = $1",
      [customerId],
    );
    return rows[0] ?? null;
  }

  private async customerIdFor(userId: string): Promise<string | null> {
    const { rows } = await this.db.query<{ stripe_customer_id: string | null }>(
      "SELECT stripe_customer_id FROM users WHERE id = $1",
      [userId],
    );
    return rows[0]?.stripe_customer_id ?? null;
  }

  // Creates the Stripe customer on first checkout and stores its id.
  private async ensureCustomer(user: PublicUser): Promise<string> {
    const existing = await this.customerIdFor(user.id);
    if (existing) return existing;
    const customer = await this.requireStripe().customers.create({
      email: user.email,
      metadata: { userId: user.id },
    });
    await this.db.query(
      "UPDATE users SET stripe_customer_id = $1 WHERE id = $2 AND stripe_customer_id IS NULL",
      [customer.id, user.id],
    );
    return customer.id;
  }
}
