import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { startTestApp, type TestContext } from "./helpers";

let ctx: TestContext;
const PASSWORD = "correct-horse-battery";

beforeAll(async () => {
  ctx = await startTestApp();
});
beforeEach(async () => {
  await ctx.reset();
});
afterAll(async () => {
  await ctx.close();
});

const server = () => ctx.app.getHttpServer();

// Signs up, verifies the email, and returns a signed-in agent plus the user id.
async function verifiedAgent(email: string, role: "user" | "admin" = "user") {
  await request(server()).post("/auth/signup").send({ email, password: PASSWORD });
  await request(server())
    .post("/auth/verify-email")
    .send({ token: ctx.tokenFor(email, "Confirm your") });
  if (role === "admin") {
    await ctx.query("UPDATE users SET role = 'admin' WHERE email = $1", [email]);
  }
  const agent = request.agent(server());
  await agent.post("/auth/login").send({ email, password: PASSWORD });
  const [{ id }] = await ctx.query<{ id: string }>("SELECT id FROM users WHERE email = $1", [
    email,
  ]);
  return { agent, userId: id };
}

async function createLink(agent: ReturnType<typeof request.agent>, slug: string) {
  const res = await agent.post("/links").send({ url: "https://example.com/landing", slug });
  expect(res.status).toBe(201);
  return res.body.link as { id: string; slug: string };
}

describe("admin access control", () => {
  it("rejects anonymous visitors with 401", async () => {
    const res = await request(server()).get("/admin/metrics");
    expect(res.status).toBe(401);
  });

  it("rejects signed-in users who are not admins with 403", async () => {
    const { agent } = await verifiedAgent("member@example.com");
    const res = await agent.get("/admin/metrics");
    expect(res.status).toBe(403);
    expect(res.body.error).toBe("forbidden");
  });

  it("lets an admin read metrics and plans", async () => {
    const { agent } = await verifiedAgent("boss@example.com", "admin");
    const metrics = await agent.get("/admin/metrics");
    expect(metrics.status).toBe(200);
    expect(metrics.body.usersTotal).toBe(1);
    expect(metrics.body.reportsOpen).toBe(0);

    const plans = await agent.get("/admin/plans");
    const ids = plans.body.plans.map((p: { id: string }) => p.id);
    expect(ids).toEqual(expect.arrayContaining(["free", "pro"]));
  });
});

describe("user management", () => {
  it("lists and searches users, treating % as a literal character", async () => {
    const { agent } = await verifiedAgent("admin@example.com", "admin");
    await verifiedAgent("alice@example.com");

    const all = await agent.get("/admin/users");
    expect(all.body.users.length).toBe(2);

    const found = await agent.get("/admin/users").query({ q: "alice" });
    expect(found.body.users.map((u: { email: string }) => u.email)).toEqual(["alice@example.com"]);

    const wildcard = await agent.get("/admin/users").query({ q: "%" });
    expect(wildcard.body.users.length).toBe(0);
  });

  it("suspends a user, signs them out, blocks login, and logs the action", async () => {
    const admin = await verifiedAgent("admin@example.com", "admin");
    const member = await verifiedAgent("member@example.com");
    expect((await member.agent.get("/auth/me")).status).toBe(200);

    const res = await admin.agent
      .patch(`/admin/users/${member.userId}`)
      .send({ status: "suspended" });
    expect(res.status).toBe(200);

    expect((await member.agent.get("/auth/me")).status).toBe(401);
    const login = await request(server())
      .post("/auth/login")
      .send({ email: "member@example.com", password: PASSWORD });
    expect(login.status).toBe(403);

    const audit = await admin.agent.get("/admin/audit");
    expect(audit.body.entries[0]).toMatchObject({
      action: "user.suspend",
      targetType: "user",
      targetId: member.userId,
      actorEmail: "admin@example.com",
    });
  });

  it("restores a suspended user so they can sign in again", async () => {
    const admin = await verifiedAgent("admin@example.com", "admin");
    const member = await verifiedAgent("member@example.com");
    await admin.agent.patch(`/admin/users/${member.userId}`).send({ status: "suspended" });
    const restored = await admin.agent
      .patch(`/admin/users/${member.userId}`)
      .send({ status: "active" });
    expect(restored.status).toBe(200);

    const login = await request(server())
      .post("/auth/login")
      .send({ email: "member@example.com", password: PASSWORD });
    expect(login.status).toBe(200);

    const audit = await admin.agent.get("/admin/audit");
    expect(audit.body.entries[0].action).toBe("user.restore");
  });

  it("stops an admin from suspending their own account", async () => {
    const admin = await verifiedAgent("admin@example.com", "admin");
    const res = await admin.agent
      .patch(`/admin/users/${admin.userId}`)
      .send({ status: "suspended" });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("cannot_suspend_self");
  });

  it("returns 404 for an unknown or malformed user id", async () => {
    const admin = await verifiedAgent("admin@example.com", "admin");
    const malformed = await admin.agent
      .patch("/admin/users/not-a-uuid")
      .send({ status: "suspended" });
    expect(malformed.status).toBe(404);
    const missing = await admin.agent
      .patch("/admin/users/00000000-0000-4000-8000-000000000000")
      .send({ status: "suspended" });
    expect(missing.status).toBe(404);
  });
});

describe("link moderation", () => {
  it("disabling a link stops its redirect at once, even when it was cached", async () => {
    const admin = await verifiedAgent("admin@example.com", "admin");
    const owner = await verifiedAgent("owner@example.com");
    const link = await createLink(owner.agent, "promo-1");

    // First hit fills the Redis cache.
    expect((await request(server()).get("/r/promo-1")).status).toBe(302);

    const disabled = await admin.agent
      .patch(`/admin/links/${link.id}`)
      .send({ status: "disabled" });
    expect(disabled.status).toBe(200);
    expect((await request(server()).get("/r/promo-1")).status).toBe(404);

    const audit = await admin.agent.get("/admin/audit");
    expect(audit.body.entries[0]).toMatchObject({
      action: "link.status",
      targetId: link.id,
      detail: { slug: "promo-1", from: "active", to: "disabled" },
    });

    await admin.agent.patch(`/admin/links/${link.id}`).send({ status: "active" });
    expect((await request(server()).get("/r/promo-1")).status).toBe(302);
  });

  it("lists links with owner email and filters by status", async () => {
    const admin = await verifiedAgent("admin@example.com", "admin");
    const owner = await verifiedAgent("owner@example.com");
    const link = await createLink(owner.agent, "promo-2");
    await admin.agent.patch(`/admin/links/${link.id}`).send({ status: "flagged" });

    const flagged = await admin.agent.get("/admin/links").query({ status: "flagged" });
    expect(flagged.body.links.map((l: { slug: string }) => l.slug)).toEqual(["promo-2"]);
    expect(flagged.body.links[0].ownerEmail).toBe("owner@example.com");

    const active = await admin.agent.get("/admin/links").query({ status: "active" });
    expect(active.body.links).toEqual([]);
  });

  it("rejects an invalid link status", async () => {
    const admin = await verifiedAgent("admin@example.com", "admin");
    const owner = await verifiedAgent("owner@example.com");
    const link = await createLink(owner.agent, "promo-3");
    const res = await admin.agent.patch(`/admin/links/${link.id}`).send({ status: "deleted" });
    expect(res.status).toBe(400);
  });
});

describe("abuse reports", () => {
  it("accepts a report from anyone, then disables the link when an admin resolves it", async () => {
    const admin = await verifiedAgent("admin@example.com", "admin");
    const owner = await verifiedAgent("owner@example.com");
    await createLink(owner.agent, "spammy");

    const report = await request(server())
      .post("/reports")
      .send({ slug: "spammy", reason: "This link leads to a phishing page." });
    expect(report.status).toBe(202);

    const open = await admin.agent.get("/admin/reports");
    expect(open.body.reports).toHaveLength(1);
    const reportId = open.body.reports[0].id as string;
    expect(open.body.reports[0].reportCount).toBe(1);

    const resolved = await admin.agent
      .post(`/admin/reports/${reportId}/resolve`)
      .send({ action: "disable_link" });
    expect(resolved.status).toBe(200);

    expect((await request(server()).get("/r/spammy")).status).toBe(404);
    const stillOpen = await admin.agent.get("/admin/reports");
    expect(stillOpen.body.reports).toEqual([]);

    const again = await admin.agent
      .post(`/admin/reports/${reportId}/resolve`)
      .send({ action: "dismiss" });
    expect(again.status).toBe(409);

    const audit = await admin.agent.get("/admin/audit");
    expect(audit.body.entries[0].action).toBe("report.resolve_disable");
  });

  it("dismisses a report without touching the link", async () => {
    const admin = await verifiedAgent("admin@example.com", "admin");
    const owner = await verifiedAgent("owner@example.com");
    await createLink(owner.agent, "fine-link");
    await request(server())
      .post("/reports")
      .send({ slug: "fine-link", reason: "Looks odd to me." });

    const [report] = (await admin.agent.get("/admin/reports")).body.reports;
    await admin.agent.post(`/admin/reports/${report.id}/resolve`).send({ action: "dismiss" });

    expect((await request(server()).get("/r/fine-link")).status).toBe(302);
    const audit = await admin.agent.get("/admin/audit");
    expect(audit.body.entries[0].action).toBe("report.dismiss");
  });

  it("returns 404 when reporting a short link that does not exist", async () => {
    const res = await request(server())
      .post("/reports")
      .send({ slug: "no-such-link", reason: "Looks wrong." });
    expect(res.status).toBe(404);
  });

  it("keeps non-admins from resolving reports", async () => {
    const admin = await verifiedAgent("admin@example.com", "admin");
    const owner = await verifiedAgent("owner@example.com");
    await createLink(owner.agent, "reported-by-x");
    await request(server())
      .post("/reports")
      .send({ slug: "reported-by-x", reason: "Suspicious redirect." });
    const [report] = (await admin.agent.get("/admin/reports")).body.reports;

    const res = await owner.agent
      .post(`/admin/reports/${report.id}/resolve`)
      .send({ action: "disable_link" });
    expect(res.status).toBe(403);
    expect((await request(server()).get("/r/reported-by-x")).status).toBe(302);
  });
});
