import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { startTestApp, type TestContext } from "./helpers";
import { trustProxyHops } from "../src/app.factory";

let ctx: TestContext;
const PASSWORD = "correct-horse-battery";

beforeAll(async () => {
  ctx = await startTestApp();
});
beforeEach(async () => {
  // Also clears the Redis rate-limit counters, so every test starts with a full allowance.
  await ctx.reset();
});
afterAll(async () => {
  await ctx.close();
});

const server = () => ctx.app.getHttpServer();

describe("rate limiting", () => {
  it("allows 10 signups per IP per hour, then returns 429 with Retry-After", async () => {
    for (let i = 0; i < 10; i++) {
      const res = await request(server())
        .post("/auth/signup")
        .send({ email: `user${i}@example.com`, password: PASSWORD });
      expect(res.status).toBe(201);
    }
    const blocked = await request(server())
      .post("/auth/signup")
      .send({ email: "user10@example.com", password: PASSWORD });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toBe("rate_limited");
    expect(Number(blocked.headers["retry-after"])).toBeGreaterThan(0);
  });

  it("limits failed login attempts to 20 per 15 minutes", async () => {
    for (let i = 0; i < 20; i++) {
      const res = await request(server())
        .post("/auth/login")
        .send({ email: "nobody@example.com", password: "wrong-password-here" });
      expect(res.status).toBe(401);
    }
    const blocked = await request(server())
      .post("/auth/login")
      .send({ email: "nobody@example.com", password: "wrong-password-here" });
    expect(blocked.status).toBe(429);
  });

  it("limits short-link reports to 10 per hour", async () => {
    for (let i = 0; i < 10; i++) {
      const res = await request(server())
        .post("/reports")
        .send({ slug: "missing-link", reason: "Looks suspicious." });
      expect(res.status).toBe(404);
    }
    const blocked = await request(server())
      .post("/reports")
      .send({ slug: "missing-link", reason: "Looks suspicious." });
    expect(blocked.status).toBe(429);
  });

  it("keeps separate counters for separate routes", async () => {
    for (let i = 0; i < 10; i++) {
      await request(server())
        .post("/auth/signup")
        .send({ email: `split${i}@example.com`, password: PASSWORD });
    }
    // Signup is exhausted, but forgot-password still has its own allowance.
    const forgot = await request(server())
      .post("/auth/forgot-password")
      .send({ email: "split0@example.com" });
    expect(forgot.status).toBe(202);
  });
});

describe("security headers and error pages", () => {
  it("sends hardened headers and hides the framework name", async () => {
    const res = await request(server()).get("/health");
    expect(res.status).toBe(200);
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-frame-options"]).toBeDefined();
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });

  it("answers unknown short links with a readable HTML page", async () => {
    const res = await request(server()).get("/r/does-not-exist");
    expect(res.status).toBe(404);
    expect(res.headers["content-type"]).toMatch(/text\/html/);
    expect(res.text).toContain("This link does not exist");
  });
});

describe("trust proxy configuration", () => {
  it("accepts a whole number of hops and defaults to none", () => {
    expect(trustProxyHops(undefined)).toBe(0);
    expect(trustProxyHops("1")).toBe(1);
    expect(trustProxyHops("2")).toBe(2);
    expect(trustProxyHops("-1")).toBe(0);
    expect(trustProxyHops("abc")).toBe(0);
  });
});
