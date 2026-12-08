import { hostname } from "node:os";
import { Pool } from "pg";
import Redis from "ioredis";
import { claimStale, ensureGroup, processNew, streamName } from "./worker-core";

// Entry point: reads click events from Redis and stores them in Postgres.
async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  const redisUrl = process.env.REDIS_URL;
  if (!databaseUrl || !redisUrl) {
    throw new Error("DATABASE_URL and REDIS_URL must be set (see .env.example).");
  }

  const pool = new Pool({ connectionString: databaseUrl, max: 4 });
  const redis = new Redis(redisUrl, { maxRetriesPerRequest: null });
  const consumer = `${hostname()}-${process.pid}`;
  const stream = streamName();

  await ensureGroup(redis, stream);
  console.log(`Worker ${consumer} reading ${stream}`);

  let lastClaim = 0;
  let stopping = false;
  const stop = () => {
    stopping = true;
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);

  while (!stopping) {
    try {
      if (Date.now() - lastClaim > 30_000) {
        lastClaim = Date.now();
        await claimStale(pool, redis, consumer, stream);
      }
      await processNew(pool, redis, consumer, stream);
    } catch (err) {
      console.error("Worker batch failed, retrying:", (err as Error).message);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }

  await redis.quit();
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
