import type { Pool } from "pg";
import type Redis from "ioredis";
import { CLICK_GROUP, CLICK_STREAM_DEFAULT } from "@atlinky/shared";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BATCH = 200;

export interface StoredClick {
  linkId: string;
  occurredAt: Date;
  country: string;
  device: string;
  referrer: string;
}

// Redis stream entries are [id, [k1, v1, k2, v2, ...]].
export type StreamEntry = [string, string[]];

export function streamName(): string {
  return process.env.CLICK_STREAM ?? CLICK_STREAM_DEFAULT;
}

export function parseEntry(entry: StreamEntry): StoredClick | null {
  const fields: Record<string, string> = {};
  for (let i = 0; i < entry[1].length; i += 2) {
    fields[entry[1][i]] = entry[1][i + 1];
  }
  const ms = Number(fields.occurredAt);
  if (!UUID.test(fields.linkId ?? "") || !Number.isFinite(ms)) return null;
  return {
    linkId: fields.linkId,
    occurredAt: new Date(ms),
    country: /^[A-Z]{2}$/.test(fields.country ?? "") ? fields.country : "unknown",
    device: (fields.device || "unknown").slice(0, 20),
    referrer: (fields.referrer || "direct").slice(0, 253),
  };
}

export async function ensureGroup(redis: Redis, stream = streamName()): Promise<void> {
  try {
    await redis.xgroup("CREATE", stream, CLICK_GROUP, "0", "MKSTREAM");
  } catch (err) {
    if (!String((err as Error).message).includes("BUSYGROUP")) throw err;
  }
}

// Writes clicks in one statement.
export async function storeClicks(pool: Pool, clicks: StoredClick[]): Promise<void> {
  if (clicks.length === 0) return;
  const values: string[] = [];
  const params: unknown[] = [];
  clicks.forEach((c, i) => {
    const b = i * 5;
    values.push(`($${b + 1}, $${b + 2}, $${b + 3}, $${b + 4}, $${b + 5})`);
    params.push(c.linkId, c.occurredAt, c.country, c.device, c.referrer);
  });
  await pool.query(
    `INSERT INTO clicks (link_id, occurred_at, country, device, referrer) VALUES ${values.join(", ")}`,
    params,
  );
}

// Reads and processes one batch of new entries. Returns how many entries were handled.
export async function processNew(
  pool: Pool,
  redis: Redis,
  consumer: string,
  stream = streamName(),
): Promise<number> {
  const res = (await redis.xreadgroup(
    "GROUP",
    CLICK_GROUP,
    consumer,
    "COUNT",
    BATCH,
    "BLOCK",
    5000,
    "STREAMS",
    stream,
    ">",
  )) as [string, StreamEntry[]][] | null;
  const entries = res?.[0]?.[1] ?? [];
  return handle(pool, redis, entries, stream);
}

// Takes over entries that were read but never acknowledged (for example after a crash).
export async function claimStale(
  pool: Pool,
  redis: Redis,
  consumer: string,
  stream = streamName(),
  minIdleMs = 60_000,
): Promise<number> {
  const result = (await redis.xautoclaim(
    stream,
    CLICK_GROUP,
    consumer,
    minIdleMs,
    "0-0",
    "COUNT",
    BATCH,
  )) as [string, StreamEntry[]];
  return handle(pool, redis, result[1] ?? [], stream);
}

// Malformed entries are acknowledged and dropped (retrying cannot fix them).
// If the database insert fails, nothing is acknowledged, so the batch is retried later.
async function handle(
  pool: Pool,
  redis: Redis,
  entries: StreamEntry[],
  stream: string,
): Promise<number> {
  if (entries.length === 0) return 0;
  const parsed = entries.map((e) => ({ id: e[0], click: parseEntry(e) }));
  const valid = parsed.filter((p) => p.click !== null).map((p) => p.click as StoredClick);
  await storeClicks(pool, valid);
  await redis.xack(stream, CLICK_GROUP, ...parsed.map((p) => p.id));
  return entries.length;
}
