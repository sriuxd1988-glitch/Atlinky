import { Pool } from "pg";
import Redis from "ioredis";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { claimStale, ensureGroup, parseEntry, processNew, storeClicks } from "../src/worker-core";
// Reuse the API's migrations so the test schema matches production.
import { runMigrations } from "../../api/src/db/migrate";

const STREAM = "atlinky:test:worker:clicks";
const LINK_ID = "11111111-2222-4333-8444-555555555555";
let pool: Pool;
let redis: Redis;

beforeAll(async () => {
  const base = process.env.DATABASE_URL!;
  const admin = new URL(base);
  admin.pathname = "/postgres";
  const adminPool = new Pool({ connectionString: admin.toString() });
  const { rowCount } = await adminPool.query(
    "SELECT 1 FROM pg_database WHERE datname = 'atlinky_worker_test'",
  );
  if (!rowCount) await adminPool.query('CREATE DATABASE "atlinky_worker_test"');
  await adminPool.end();

  const testUrl = new URL(base);
  testUrl.pathname = "/atlinky_worker_test";
  pool = new Pool({ connectionString: testUrl.toString() });
  await runMigrations(pool);

  const redisBase = (process.env.REDIS_URL ?? "redis://localhost:6379").replace(/\/\d+$/, "");
  redis = new Redis(`${redisBase}/2`, { maxRetriesPerRequest: 1 });
});

beforeEach(async () => {
  await redis.flushdb();
  await pool.query("TRUNCATE users, links, clicks RESTART IDENTITY CASCADE");
  await pool.query(
    "INSERT INTO users (id, email, password_hash) VALUES ('99999999-9999-4999-8999-999999999999', 'w@example.com', 'x')",
  );
  await pool.query(
    "INSERT INTO links (id, user_id, slug, target_url) VALUES ($1, '99999999-9999-4999-8999-999999999999', 'worker-link', 'https://example.com')",
    [LINK_ID],
  );
  await ensureGroup(redis, STREAM);
});

afterAll(async () => {
  await redis.quit();
  await pool.end();
});

function eventFields(overrides: Record<string, string> = {}) {
  return {
    linkId: LINK_ID,
    occurredAt: String(Date.UTC(2026, 11, 8, 12, 0, 0)),
    country: "IN",
    device: "mobile",
    referrer: "twitter.com",
    ...overrides,
  };
}

async function add(fields: Record<string, string>) {
  await redis.xadd(STREAM, "*", ...Object.entries(fields).flat());
}

describe("parseEntry", () => {
  it("parses a valid event", () => {
    const parsed = parseEntry([
      "1-0",
      [
        "linkId",
        LINK_ID,
        "occurredAt",
        "1000",
        "country",
        "IN",
        "device",
        "mobile",
        "referrer",
        "t.co",
      ],
    ]);
    expect(parsed).toEqual({
      linkId: LINK_ID,
      occurredAt: new Date(1000),
      country: "IN",
      device: "mobile",
      referrer: "t.co",
    });
  });

  it("rejects a bad link id", () => {
    expect(parseEntry(["1-0", ["linkId", "not-a-uuid", "occurredAt", "1000"]])).toBeNull();
  });

  it("maps unknown country codes to 'unknown'", () => {
    const parsed = parseEntry(["1-0", ["linkId", LINK_ID, "occurredAt", "1000", "country", "xx1"]]);
    expect(parsed?.country).toBe("unknown");
  });
});

describe("processing the click stream", () => {
  it("stores valid clicks, drops malformed ones, and acknowledges the batch", async () => {
    await add(eventFields());
    await add(eventFields({ country: "US", device: "desktop", referrer: "direct" }));
    await add(eventFields({ linkId: "bad-id" }));

    const handled = await processNew(pool, redis, "test-consumer", STREAM);
    expect(handled).toBe(3);

    const rows = await pool.query("SELECT country, device, referrer FROM clicks ORDER BY id");
    expect(rows.rows).toEqual([
      { country: "IN", device: "mobile", referrer: "twitter.com" },
      { country: "US", device: "desktop", referrer: "direct" },
    ]);

    const pending = await redis.xpending(STREAM, "analytics-workers");
    expect(pending[0]).toBe(0);
  });

  it("keeps entries pending when the database write fails, then recovers them", async () => {
    await add(eventFields());
    await add(eventFields({ country: "GB" }));

    const brokenPool = {
      query: async () => {
        throw new Error("database unavailable");
      },
    } as unknown as Pool;
    await expect(processNew(brokenPool, redis, "test-consumer", STREAM)).rejects.toThrow(
      "database unavailable",
    );

    const pending = await redis.xpending(STREAM, "analytics-workers");
    expect(pending[0]).toBe(2);
    const stored = await pool.query("SELECT count(*)::int AS n FROM clicks");
    expect(stored.rows[0].n).toBe(0);

    // A later worker reclaims entries that have been idle long enough (0 ms here for the test).
    const recovered = await claimStale(pool, redis, "rescuer", STREAM, 0);
    expect(recovered).toBe(2);
    const after = await pool.query("SELECT count(*)::int AS n FROM clicks");
    expect(after.rows[0].n).toBe(2);
    expect((await redis.xpending(STREAM, "analytics-workers"))[0]).toBe(0);
  });

  it("returns 0 when there is nothing new", async () => {
    expect(await processNew(pool, redis, "test-consumer", STREAM)).toBe(0);
  });

  it("stores a batch directly", async () => {
    await storeClicks(pool, [
      {
        linkId: LINK_ID,
        occurredAt: new Date(),
        country: "DE",
        device: "tablet",
        referrer: "direct",
      },
    ]);
    const rows = await pool.query("SELECT count(*)::int AS n FROM clicks WHERE country = 'DE'");
    expect(rows.rows[0].n).toBe(1);
  });
});
