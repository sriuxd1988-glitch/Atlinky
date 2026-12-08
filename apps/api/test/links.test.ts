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

// Signs up, verifies the email, and returns an agent signed in as that user.
async function verifiedAgent(email: string) {
  await request(server()).post("/auth/signup").send({ email, password: PASSWORD });
  const token = ctx.tokenFor(email, "Confirm your");
  await request(server()).post("/auth/verify-email").send({ token });
  const agent = request.agent(server());
  await agent.post("/auth/login").send({ email, password: PASSWORD });
  return agent;
}

describe("creating links", () => {
  it("requires a signed-in user", async () => {
    const res = await request(server()).post("/links").send({ url: "https://example.com" });
    expect(res.status).toBe(401);
  });

  it("requires a verified email", async () => {
    const agent = request.agent(server());
    await agent.post("/auth/signup").send({ email: "unverified@example.com", password: PASSWORD });
    const res = await agent.post("/links").send({ url: "https://example.com" });
    expect(res.status).toBe(403);
    expect(res.body.error).toBe("email_not_verified");
  });

  it("creates a link with a random back-half", async () => {
    const agent = await verifiedAgent("u@example.com");
    const res = await agent.post("/links").send({ url: "https://example.com/some/long/path?x=1" });
    expect(res.status).toBe(201);
    expect(res.body.link.slug).toMatch(/^[a-z0-9]{7}$/);
    expect(res.body.link.shortUrl).toBe(`http://localhost:3000/r/${res.body.link.slug}`);
    expect(res.body.link.targetUrl).toBe("https://example.com/some/long/path?x=1");
  });

  it("uses a custom back-half and stores it in lowercase", async () => {
    const agent = await verifiedAgent("c@example.com");
    const res = await agent
      .post("/links")
      .send({ url: "https://example.com/sale", slug: "Spring-Sale" });
    expect(res.status).toBe(201);
    expect(res.body.link.slug).toBe("spring-sale");
  });

  it("rejects a taken back-half with 409", async () => {
    const agent = await verifiedAgent("t@example.com");
    await agent.post("/links").send({ url: "https://example.com/1", slug: "taken-one" });
    const res = await agent
      .post("/links")
      .send({ url: "https://example.com/2", slug: "taken-one" });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe("slug_taken");
  });

  it("rejects reserved back-halves and non-web URLs", async () => {
    const agent = await verifiedAgent("bad@example.com");
    const reserved = await agent
      .post("/links")
      .send({ url: "https://example.com", slug: "dashboard" });
    expect(reserved.status).toBe(400);

    const scheme = await agent.post("/links").send({ url: "javascript:alert(1)" });
    expect(scheme.status).toBe(400);
  });

  it("enforces the Free plan limit of 25 links per month", async () => {
    const agent = await verifiedAgent("limit@example.com");
    const [{ id }] = await ctx.query<{ id: string }>(
      "SELECT id FROM users WHERE email = 'limit@example.com'",
    );
    for (let i = 0; i < 25; i++) {
      await ctx.query("INSERT INTO links (user_id, slug, target_url) VALUES ($1, $2, $3)", [
        id,
        `seed-${i}`,
        "https://example.com",
      ]);
    }
    const res = await agent.post("/links").send({ url: "https://example.com/26" });
    expect(res.status).toBe(403);
    expect(res.body.error).toBe("plan_limit_reached");
  });
});

describe("listing and opening links", () => {
  it("lists only the signed-in user's links with usage", async () => {
    const a = await verifiedAgent("owner@example.com");
    const b = await verifiedAgent("other@example.com");
    await a.post("/links").send({ url: "https://example.com/mine", slug: "owner-link" });
    await b.post("/links").send({ url: "https://example.com/theirs", slug: "other-link" });

    const res = await a.get("/links");
    expect(res.status).toBe(200);
    expect(res.body.links.map((l: { slug: string }) => l.slug)).toEqual(["owner-link"]);
    expect(res.body.usage).toEqual({ used: 1, limit: 25, period: "month" });
  });

  it("redirects an active short link to its target", async () => {
    const agent = await verifiedAgent("redir@example.com");
    await agent.post("/links").send({ url: "https://example.com/landing", slug: "go-here" });

    const res = await request(server()).get("/r/go-here");
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe("https://example.com/landing");
  });

  it("returns 404 for unknown and disabled links", async () => {
    const agent = await verifiedAgent("off@example.com");
    await agent.post("/links").send({ url: "https://example.com/off", slug: "off-link" });
    await ctx.query("UPDATE links SET status = 'disabled' WHERE slug = 'off-link'");

    expect((await request(server()).get("/r/off-link")).status).toBe(404);
    expect((await request(server()).get("/r/does-not-exist")).status).toBe(404);
  });
});
