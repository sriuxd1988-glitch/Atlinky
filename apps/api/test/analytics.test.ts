import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { startTestApp, type TestContext } from "./helpers";
import { dayKeys } from "../src/links/analytics.service";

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

async function verifiedAgent(email: string) {
  await request(server()).post("/auth/signup").send({ email, password: PASSWORD });
  await request(server())
    .post("/auth/verify-email")
    .send({ token: ctx.tokenFor(email, "Confirm your") });
  const agent = request.agent(server());
  await agent.post("/auth/login").send({ email, password: PASSWORD });
  return agent;
}

// Inserts clicks at a fixed number of days ago (UTC noon, so they land on the intended day).
async function seedClicks(
  linkId: string,
  daysAgo: number,
  count: number,
  country: string,
  device: string,
  referrer: string,
) {
  const when = new Date();
  when.setUTCHours(12, 0, 0, 0);
  when.setUTCDate(when.getUTCDate() - daysAgo);
  for (let i = 0; i < count; i++) {
    await ctx.query(
      "INSERT INTO clicks (link_id, occurred_at, country, device, referrer) VALUES ($1, $2, $3, $4, $5)",
      [linkId, when, country, device, referrer],
    );
  }
}

describe("analytics matches stored clicks", () => {
  it("returns exact totals, daily series, and breakdowns for seeded clicks", async () => {
    const agent = await verifiedAgent("stats@example.com");
    const created = await agent
      .post("/links")
      .send({ url: "https://example.com/stats", slug: "stats-link" });
    const linkId: string = created.body.link.id;

    await seedClicks(linkId, 0, 5, "IN", "mobile", "twitter.com");
    await seedClicks(linkId, 1, 3, "US", "desktop", "direct");
    await seedClicks(linkId, 3, 2, "IN", "desktop", "twitter.com");
    await seedClicks(linkId, 10, 4, "GB", "tablet", "news.example"); // outside the 7 day window

    const res = await agent.get(`/links/${linkId}/analytics?range=7`);
    expect(res.status).toBe(200);
    expect(res.body.totals.clicks).toBe(10);
    expect(res.body.link.clicks).toBe(14);
    expect(res.body.series).toHaveLength(7);

    const byDay = Object.fromEntries(
      res.body.series.map((p: { day: string; clicks: number }) => [p.day, p.clicks]),
    );
    const [d6, d5, d4, d3, d2, d1, d0] = dayKeys(7);
    expect(byDay[d0]).toBe(5);
    expect(byDay[d1]).toBe(3);
    expect(byDay[d3]).toBe(2);
    expect(byDay[d6]).toBe(0);
    expect(byDay[d2]).toBe(0);
    expect(byDay[d4]).toBe(0);
    expect(byDay[d5]).toBe(0);

    expect(res.body.countries).toEqual([
      { label: "IN", clicks: 7 },
      { label: "US", clicks: 3 },
    ]);
    expect(res.body.devices).toEqual([
      { label: "desktop", clicks: 5 },
      { label: "mobile", clicks: 5 },
    ]);
    expect(res.body.referrers).toEqual([
      { label: "twitter.com", clicks: 7 },
      { label: "direct", clicks: 3 },
    ]);
  });

  it("caps the range at the Free plan history limit", async () => {
    const agent = await verifiedAgent("history@example.com");
    const created = await agent
      .post("/links")
      .send({ url: "https://example.com/h", slug: "history-link" });
    const res = await agent.get(`/links/${created.body.link.id}/analytics?range=90`);
    expect(res.status).toBe(200);
    expect(res.body.range).toEqual({
      days: 7,
      requestedDays: 90,
      limitedByPlan: true,
      historyDays: 7,
    });
  });

  it("returns 404 for another user's link", async () => {
    const owner = await verifiedAgent("own@example.com");
    const other = await verifiedAgent("nosy@example.com");
    const created = await owner
      .post("/links")
      .send({ url: "https://example.com/private", slug: "private-link" });
    const res = await other.get(`/links/${created.body.link.id}/analytics`);
    expect(res.status).toBe(404);
  });
});

describe("redirect cache and click events", () => {
  it("caches the target in Redis and clears it on invalidation", async () => {
    const agent = await verifiedAgent("cache@example.com");
    await agent.post("/links").send({ url: "https://example.com/cached", slug: "cached-link" });

    await request(server()).get("/r/cached-link");
    expect(await ctx.redis.get("atlinky:link:cached-link")).toContain("https://example.com/cached");

    await ctx.redis.del("atlinky:link:cached-link");
    const res = await request(server()).get("/r/cached-link");
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe("https://example.com/cached");
  });

  it("writes one click event per redirect with device, referrer and country", async () => {
    const agent = await verifiedAgent("events@example.com");
    await agent.post("/links").send({ url: "https://example.com/e", slug: "event-link" });

    await request(server())
      .get("/r/event-link")
      .set("User-Agent", "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile")
      .set("Referer", "https://www.example-social.com/post/1")
      .set("CF-IPCountry", "de");

    // Click events are written in the background, so poll briefly for the entry.
    let entries: [string, string[]][] = [];
    for (let i = 0; i < 50 && entries.length === 0; i++) {
      entries = (await ctx.redis.xrange("atlinky:test:api:clicks", "-", "+")) as [
        string,
        string[],
      ][];
      if (entries.length === 0) await new Promise((r) => setTimeout(r, 20));
    }
    expect(entries).toHaveLength(1);
    const fields = Object.fromEntries(
      (entries[0][1] as string[]).reduce<string[][]>(
        (acc, v, i, arr) => (i % 2 === 0 ? [...acc, [v, arr[i + 1]]] : acc),
        [],
      ),
    );
    expect(fields.device).toBe("mobile");
    expect(fields.referrer).toBe("example-social.com");
    expect(fields.country).toBe("DE");
  });

  it("does not record clicks for missing links", async () => {
    await request(server()).get("/r/no-such-link");
    expect(await ctx.redis.xlen("atlinky:test:api:clicks")).toBe(0);
  });
});

describe("QR codes", () => {
  it("serves a PNG and an SVG for an owned link", async () => {
    const agent = await verifiedAgent("qr@example.com");
    const created = await agent
      .post("/links")
      .send({ url: "https://example.com/qr", slug: "qr-link" });
    const id = created.body.link.id;

    const png = await agent.get(`/links/${id}/qr?format=png`).buffer(true).parse(binary);
    expect(png.status).toBe(200);
    expect(png.headers["content-type"]).toBe("image/png");
    expect(png.body.subarray(0, 4).toString("hex")).toBe("89504e47");

    const svg = await agent.get(`/links/${id}/qr?format=svg&download=1`).buffer(true).parse(binary);
    expect(svg.status).toBe(200);
    expect(svg.headers["content-type"]).toContain("image/svg+xml");
    expect(svg.headers["content-disposition"]).toContain("attachment");
    expect(svg.body.toString("utf8")).toContain("<svg");
  });

  it("requires sign-in", async () => {
    const res = await request(server()).get("/links/00000000-0000-0000-0000-000000000000/qr");
    expect(res.status).toBe(401);
  });
});

// Reads binary responses into a Buffer for PNG assertions.
function binary(res: NodeJS.ReadableStream, callback: (err: Error | null, body: Buffer) => void) {
  const chunks: Buffer[] = [];
  res.on("data", (c: Buffer) => chunks.push(c));
  res.on("end", () => callback(null, Buffer.concat(chunks)));
  res.on("error", (err: Error) => callback(err, Buffer.alloc(0)));
}
