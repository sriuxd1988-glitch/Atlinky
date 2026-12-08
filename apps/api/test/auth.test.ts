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

describe("signup and login", () => {
  it("signs up, sets a session cookie, and sends a verification email", async () => {
    const res = await request(server())
      .post("/auth/signup")
      .send({ email: "New.User@Example.com", password: PASSWORD });

    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe("new.user@example.com");
    expect(res.body.user.emailVerified).toBe(false);
    expect(res.headers["set-cookie"][0]).toMatch(/atlinky_session=.*HttpOnly/);
    expect(ctx.sent.some((m) => m.subject.includes("Confirm your"))).toBe(true);
  });

  it("rejects a duplicate email with 409", async () => {
    await request(server())
      .post("/auth/signup")
      .send({ email: "a@example.com", password: PASSWORD });
    const res = await request(server())
      .post("/auth/signup")
      .send({ email: "A@example.com", password: PASSWORD });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe("email_taken");
  });

  it("rejects a short password with 400", async () => {
    const res = await request(server())
      .post("/auth/signup")
      .send({ email: "b@example.com", password: "short" });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("invalid_input");
  });

  it("returns 401 for a wrong password and 200 for the right one", async () => {
    await request(server())
      .post("/auth/signup")
      .send({ email: "c@example.com", password: PASSWORD });

    const bad = await request(server())
      .post("/auth/login")
      .send({ email: "c@example.com", password: "wrong-password-1" });
    expect(bad.status).toBe(401);
    expect(bad.body.error).toBe("invalid_credentials");

    const good = await request(server())
      .post("/auth/login")
      .send({ email: "c@example.com", password: PASSWORD });
    expect(good.status).toBe(200);
    expect(good.body.user.email).toBe("c@example.com");
  });

  it("returns 401 from /auth/me without a session", async () => {
    const res = await request(server()).get("/auth/me");
    expect(res.status).toBe(401);
  });

  it("blocks login for a suspended account", async () => {
    await request(server())
      .post("/auth/signup")
      .send({ email: "s@example.com", password: PASSWORD });
    await ctx.query("UPDATE users SET status = 'suspended' WHERE email = 's@example.com'");
    const res = await request(server())
      .post("/auth/login")
      .send({ email: "s@example.com", password: PASSWORD });
    expect(res.status).toBe(403);
    expect(res.body.error).toBe("account_suspended");
  });
});

describe("email verification", () => {
  it("verifies with the emailed token, and the token cannot be reused", async () => {
    await request(server())
      .post("/auth/signup")
      .send({ email: "v@example.com", password: PASSWORD });
    const token = ctx.tokenFor("v@example.com", "Confirm your");

    const ok = await request(server()).post("/auth/verify-email").send({ token });
    expect(ok.status).toBe(200);

    const me = await request(server())
      .post("/auth/login")
      .send({ email: "v@example.com", password: PASSWORD });
    expect(me.body.user.emailVerified).toBe(true);

    const again = await request(server()).post("/auth/verify-email").send({ token });
    expect(again.status).toBe(400);
    expect(again.body.error).toBe("invalid_token");
  });

  it("rejects an unknown token", async () => {
    const res = await request(server())
      .post("/auth/verify-email")
      .send({ token: "x".repeat(43) });
    expect(res.status).toBe(400);
  });
});

describe("password reset", () => {
  it("returns 202 for unknown emails so the response does not reveal accounts", async () => {
    const res = await request(server())
      .post("/auth/forgot-password")
      .send({ email: "nobody@example.com" });
    expect(res.status).toBe(202);
    expect(ctx.sent.length).toBe(0);
  });

  it("resets the password, signs out old sessions, and accepts the new password", async () => {
    await request(server())
      .post("/auth/signup")
      .send({ email: "r@example.com", password: PASSWORD });
    const agent = request.agent(server());
    await agent.post("/auth/login").send({ email: "r@example.com", password: PASSWORD });

    await request(server()).post("/auth/forgot-password").send({ email: "r@example.com" });
    const token = ctx.tokenFor("r@example.com", "Reset your");

    const reset = await request(server())
      .post("/auth/reset-password")
      .send({ token, password: "brand-new-password-1" });
    expect(reset.status).toBe(200);

    const oldSession = await agent.get("/auth/me");
    expect(oldSession.status).toBe(401);

    const login = await request(server())
      .post("/auth/login")
      .send({ email: "r@example.com", password: "brand-new-password-1" });
    expect(login.status).toBe(200);
  });
});
