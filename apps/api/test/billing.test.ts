import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { startTestApp, type TestContext } from "./helpers";

let ctx: TestContext;
const PASSWORD = "correct-horse-battery";
const WEBHOOK_SECRET = "whsec_test_secret";
const PERIOD_END = 1767225600; // a fixed Unix time, the exact date does not matter here

beforeAll(async () => {
  ctx = await startTestApp();
});
beforeEach(async () => {
  await ctx.reset();
  vi.restoreAllMocks();
});
afterAll(async () => {
  await ctx.close();
});

const server = () => ctx.app.getHttpServer();

async function verifiedAgent(email: string) {
  await request(server()).post("/auth/signup").send({ email, password: PASSWORD });
  await request(server())
    .post("/auth/verify-email")
    .send({ token: ctx.tokenFor(email, "Confirm your") });
  const agent = request.agent(server());
  await agent.post("/auth/login").send({ email, password: PASSWORD });
  const [{ id }] = await ctx.query<{ id: string }>("SELECT id FROM users WHERE email = $1", [
    email,
  ]);
  return { agent, userId: id };
}

function subscriptionEvent(opts: {
  eventId?: string;
  type?: string;
  subId?: string;
  customer: string;
  status: string;
  price?: string;
  interval?: "month" | "year";
  cancelAtPeriodEnd?: boolean;
}) {
  return {
    id: opts.eventId ?? `evt_${Math.random().toString(36).slice(2)}`,
    object: "event",
    type: opts.type ?? "customer.subscription.updated",
    data: {
      object: {
        id: opts.subId ?? "sub_test_1",
        object: "subscription",
        customer: opts.customer,
        status: opts.status,
        cancel_at_period_end: opts.cancelAtPeriodEnd ?? false,
        metadata: {},
        items: {
          data: [
            {
              current_period_end: PERIOD_END,
              price: {
                id: opts.price ?? "price_test_monthly",
                recurring: { interval: opts.interval ?? "month" },
              },
            },
          ],
        },
      },
    },
  };
}

// Sends a Stripe-signed webhook, the same way Stripe does.
function sendWebhook(event: object, secret = WEBHOOK_SECRET) {
  const payload = JSON.stringify(event);
  const header = ctx.stripe.webhooks.generateTestHeaderString({ payload, secret });
  return request(server())
    .post("/billing/webhook")
    .set("Content-Type", "application/json")
    .set("Stripe-Signature", header)
    .send(payload);
}

async function seedLinks(userId: string, count: number) {
  for (let i = 0; i < count; i++) {
    await ctx.query("INSERT INTO links (user_id, slug, target_url) VALUES ($1, $2, $3)", [
      userId,
      `seed-${i}`,
      "https://example.com",
    ]);
  }
}

describe("checkout and billing portal", () => {
  it("reports the Free plan with no subscription", async () => {
    const { agent } = await verifiedAgent("status@example.com");
    const res = await agent.get("/billing/status");
    expect(res.status).toBe(200);
    expect(res.body.plan).toEqual({ id: "free", name: "Free" });
    expect(res.body.billingConfigured).toBe(true);
    expect(res.body.subscription).toBeNull();
  });

  it("requires a verified email before checkout", async () => {
    const agent = request.agent(server());
    await agent.post("/auth/signup").send({ email: "unverified@example.com", password: PASSWORD });
    const res = await agent.post("/billing/checkout").send({ interval: "month" });
    expect(res.status).toBe(403);
    expect(res.body.error).toBe("email_not_verified");
  });

  it("creates a Stripe customer and a monthly subscription checkout", async () => {
    const { agent, userId } = await verifiedAgent("buyer@example.com");
    const customers = vi
      .spyOn(ctx.stripe.customers, "create")
      .mockResolvedValue({ id: "cus_test_buyer" } as never);
    const sessions = vi
      .spyOn(ctx.stripe.checkout.sessions, "create")
      .mockResolvedValue({ url: "https://checkout.stripe.test/session_1" } as never);

    const res = await agent.post("/billing/checkout").send({ interval: "month" });
    expect(res.status).toBe(200);
    expect(res.body.url).toBe("https://checkout.stripe.test/session_1");

    expect(customers).toHaveBeenCalledWith(expect.objectContaining({ email: "buyer@example.com" }));
    expect(sessions).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "subscription",
        customer: "cus_test_buyer",
        client_reference_id: userId,
        line_items: [{ price: "price_test_monthly", quantity: 1 }],
      }),
    );
    const [{ stripe_customer_id }] = await ctx.query<{ stripe_customer_id: string }>(
      "SELECT stripe_customer_id FROM users WHERE id = $1",
      [userId],
    );
    expect(stripe_customer_id).toBe("cus_test_buyer");
  });

  it("uses the yearly price for yearly checkout", async () => {
    const { agent } = await verifiedAgent("yearly@example.com");
    vi.spyOn(ctx.stripe.customers, "create").mockResolvedValue({ id: "cus_test_yearly" } as never);
    const sessions = vi
      .spyOn(ctx.stripe.checkout.sessions, "create")
      .mockResolvedValue({ url: "https://x.test" } as never);
    await agent.post("/billing/checkout").send({ interval: "year" });
    expect(sessions.mock.calls[0][0]).toEqual(
      expect.objectContaining({ line_items: [{ price: "price_test_yearly", quantity: 1 }] }),
    );
  });

  it("rejects an invalid interval", async () => {
    const { agent } = await verifiedAgent("bad-interval@example.com");
    const res = await agent.post("/billing/checkout").send({ interval: "weekly" });
    expect(res.status).toBe(400);
  });

  it("opens the billing portal only for customers", async () => {
    const { agent, userId } = await verifiedAgent("portal@example.com");
    const none = await agent.post("/billing/portal");
    expect(none.status).toBe(400);
    expect(none.body.error).toBe("no_billing_account");

    await ctx.query("UPDATE users SET stripe_customer_id = 'cus_portal' WHERE id = $1", [userId]);
    vi.spyOn(ctx.stripe.billingPortal.sessions, "create").mockResolvedValue({
      url: "https://portal.stripe.test/1",
    } as never);
    const ok = await agent.post("/billing/portal");
    expect(ok.status).toBe(200);
    expect(ok.body.url).toBe("https://portal.stripe.test/1");
  });
});

describe("webhooks and plan changes", () => {
  it("rejects a webhook with a bad signature", async () => {
    const event = subscriptionEvent({ customer: "cus_x", status: "active" });
    const res = await sendWebhook(event, "whsec_wrong");
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("invalid_signature");
  });

  it("upgrades to Pro when a subscription becomes active, lifting the link limit", async () => {
    const { agent, userId } = await verifiedAgent("upgrade@example.com");
    await ctx.query("UPDATE users SET stripe_customer_id = 'cus_upgrade' WHERE id = $1", [userId]);
    await seedLinks(userId, 25);

    const blocked = await agent.post("/links").send({ url: "https://example.com/26" });
    expect(blocked.status).toBe(403);
    expect(blocked.body.error).toBe("plan_limit_reached");

    const res = await sendWebhook(
      subscriptionEvent({
        type: "customer.subscription.created",
        customer: "cus_upgrade",
        status: "active",
      }),
    );
    expect(res.status).toBe(200);

    const me = await agent.get("/auth/me");
    expect(me.body.user.plan).toEqual({
      id: "pro",
      name: "Pro",
      monthlyLinkLimit: null,
      historyDays: 365,
    });

    const created = await agent.post("/links").send({ url: "https://example.com/26" });
    expect(created.status).toBe(201);

    const status = await agent.get("/billing/status");
    expect(status.body.plan.id).toBe("pro");
    expect(status.body.subscription).toEqual({
      interval: "month",
      status: "active",
      currentPeriodEnd: new Date(PERIOD_END * 1000).toISOString(),
      cancelAtPeriodEnd: false,
    });
  });

  it("ignores a repeated event id so it is applied only once", async () => {
    const { agent, userId } = await verifiedAgent("dupe@example.com");
    await ctx.query("UPDATE users SET stripe_customer_id = 'cus_dupe' WHERE id = $1", [userId]);
    const first = subscriptionEvent({
      eventId: "evt_dupe_1",
      customer: "cus_dupe",
      status: "active",
    });
    expect((await sendWebhook(first)).body.duplicate).toBe(false);

    // Same event id, different content: must be ignored.
    const replay = subscriptionEvent({
      eventId: "evt_dupe_1",
      customer: "cus_dupe",
      status: "canceled",
    });
    const res = await sendWebhook(replay);
    expect(res.body.duplicate).toBe(true);
    expect((await agent.get("/auth/me")).body.user.plan.id).toBe("pro");
  });

  it("returns to Free when the subscription is deleted, restoring the link limit", async () => {
    const { agent, userId } = await verifiedAgent("downgrade@example.com");
    await ctx.query("UPDATE users SET stripe_customer_id = 'cus_down' WHERE id = $1", [userId]);
    await sendWebhook(
      subscriptionEvent({ eventId: "evt_d1", customer: "cus_down", status: "active" }),
    );
    await sendWebhook(
      subscriptionEvent({
        eventId: "evt_d2",
        type: "customer.subscription.deleted",
        customer: "cus_down",
        status: "canceled",
      }),
    );

    expect((await agent.get("/auth/me")).body.user.plan.id).toBe("free");
    await seedLinks(userId, 25);
    const res = await agent.post("/links").send({ url: "https://example.com/over" });
    expect(res.status).toBe(403);
    expect(res.body.error).toBe("plan_limit_reached");
    expect(res.body.message).toContain("Free plan");
  });

  it("keeps Pro while a payment is retried (past_due), and reports cancel-at-period-end", async () => {
    const { agent, userId } = await verifiedAgent("pastdue@example.com");
    await ctx.query("UPDATE users SET stripe_customer_id = 'cus_pd' WHERE id = $1", [userId]);
    await sendWebhook(
      subscriptionEvent({ eventId: "evt_pd1", customer: "cus_pd", status: "past_due" }),
    );
    expect((await agent.get("/auth/me")).body.user.plan.id).toBe("pro");

    await sendWebhook(
      subscriptionEvent({
        eventId: "evt_pd2",
        customer: "cus_pd",
        status: "active",
        cancelAtPeriodEnd: true,
      }),
    );
    const status = await agent.get("/billing/status");
    expect(status.body.subscription.cancelAtPeriodEnd).toBe(true);
    expect(status.body.plan.id).toBe("pro");
  });

  it("switches between monthly and yearly by updating the subscription price", async () => {
    const { agent, userId } = await verifiedAgent("switch@example.com");
    await ctx.query("UPDATE users SET stripe_customer_id = 'cus_switch' WHERE id = $1", [userId]);
    await sendWebhook(
      subscriptionEvent({ eventId: "evt_s1", customer: "cus_switch", status: "active" }),
    );
    await sendWebhook(
      subscriptionEvent({
        eventId: "evt_s2",
        customer: "cus_switch",
        status: "active",
        price: "price_test_yearly",
        interval: "year",
      }),
    );
    const status = await agent.get("/billing/status");
    expect(status.body.subscription.interval).toBe("year");
    expect(status.body.plan.id).toBe("pro");
  });

  it("does not change the plan for an unknown price", async () => {
    const { agent, userId } = await verifiedAgent("unknown-price@example.com");
    await ctx.query("UPDATE users SET stripe_customer_id = 'cus_unknown' WHERE id = $1", [userId]);
    await sendWebhook(
      subscriptionEvent({
        eventId: "evt_u1",
        customer: "cus_unknown",
        status: "active",
        price: "price_other_product",
      }),
    );
    expect((await agent.get("/auth/me")).body.user.plan.id).toBe("free");
  });

  it("blocks a second checkout for a Pro user", async () => {
    const { agent, userId } = await verifiedAgent("already@example.com");
    await ctx.query(
      "UPDATE users SET stripe_customer_id = 'cus_already', plan_id = 'pro' WHERE id = $1",
      [userId],
    );
    const res = await agent.post("/billing/checkout").send({ interval: "month" });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe("already_pro");
  });

  it("gives Pro users a one-year analytics window", async () => {
    const { agent, userId } = await verifiedAgent("analytics-pro@example.com");
    await ctx.query("UPDATE users SET plan_id = 'pro' WHERE id = $1", [userId]);
    const created = await agent
      .post("/links")
      .send({ url: "https://example.com/pro", slug: "pro-link" });
    const res = await agent.get(`/links/${created.body.link.id}/analytics?range=365`);
    expect(res.status).toBe(200);
    expect(res.body.range).toEqual({
      days: 365,
      requestedDays: 365,
      limitedByPlan: false,
      historyDays: 365,
    });
  });
});
