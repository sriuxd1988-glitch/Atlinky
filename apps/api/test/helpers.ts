import { Pool } from "pg";
import type { INestApplication } from "@nestjs/common";
import { createApp } from "../src/app.factory";
import { runMigrations } from "../src/db/migrate";
import { MailService, type MailMessage } from "../src/mail/mail.service";
import Redis from "ioredis";
import { STRIPE } from "../src/billing/stripe.provider";
import type Stripe from "stripe";

// Tests run against a separate database so dev data is never touched.
export async function prepareTestDatabase(): Promise<void> {
  const base = process.env.DATABASE_URL;
  if (!base) throw new Error("DATABASE_URL must be set (see .env.example).");

  const admin = new URL(base);
  admin.pathname = "/postgres";
  const adminPool = new Pool({ connectionString: admin.toString() });
  try {
    const { rowCount } = await adminPool.query(
      "SELECT 1 FROM pg_database WHERE datname = 'atlinky_test'",
    );
    if (!rowCount) await adminPool.query('CREATE DATABASE "atlinky_test"');
  } finally {
    await adminPool.end();
  }

  const testUrl = new URL(base);
  testUrl.pathname = "/atlinky_test";
  process.env.DATABASE_URL = testUrl.toString();
  process.env.APP_URL = "http://localhost:3000";
  process.env.SHORT_LINK_BASE = "http://localhost:3000/r";
  process.env.EMAIL_PROVIDER = "console";
  process.env.CLICK_STREAM = "atlinky:test:api:clicks";
  // Use Redis database 1 for tests so flushing it never touches dev data (database 0).
  const redisBase = (process.env.REDIS_URL ?? "redis://localhost:6379").replace(/\/\d+$/, "");
  process.env.REDIS_URL = `${redisBase}/1`;
  // Fake Stripe settings. Tests replace the Stripe client methods, so no network calls happen.
  process.env.STRIPE_SECRET_KEY = "sk_test_fake_for_tests";
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_test_secret";
  process.env.STRIPE_PRICE_PRO_MONTHLY = "price_test_monthly";
  process.env.STRIPE_PRICE_PRO_YEARLY = "price_test_yearly";

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    await runMigrations(pool);
  } finally {
    await pool.end();
  }
}

export interface TestContext {
  app: INestApplication;
  sent: MailMessage[];
  reset(): Promise<void>;
  tokenFor(email: string, subjectIncludes: string): string;
  query<T = unknown>(sql: string, params?: unknown[]): Promise<T[]>;
  redis: Redis;
  stripe: Stripe;
  close(): Promise<void>;
}

export async function startTestApp(): Promise<TestContext> {
  await prepareTestDatabase();
  const app = await createApp();
  await app.init();

  const sent: MailMessage[] = [];
  const mail = app.get(MailService);
  mail.send = async (message: MailMessage) => {
    sent.push(message);
  };

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const redis = new Redis(process.env.REDIS_URL!, { maxRetriesPerRequest: 1 });
  const stripe = app.get<Stripe>(STRIPE);

  return {
    app,
    sent,
    redis,
    stripe,
    async reset() {
      sent.length = 0;
      await pool.query(
        "TRUNCATE users, sessions, auth_tokens, links, clicks, subscriptions, stripe_events, audit_logs, abuse_reports RESTART IDENTITY CASCADE",
      );
      await redis.flushdb();
    },
    tokenFor(email: string, subjectIncludes: string) {
      const msg = [...sent]
        .reverse()
        .find((m) => m.to === email.toLowerCase() && m.subject.includes(subjectIncludes));
      const match = msg?.text.match(/token=([A-Za-z0-9_-]+)/);
      if (!match) throw new Error(`No "${subjectIncludes}" email for ${email}`);
      return match[1];
    },
    async query<T = unknown>(sql: string, params: unknown[] = []) {
      const { rows } = await pool.query(sql, params);
      return rows as T[];
    },
    async close() {
      await pool.end();
      await redis.quit();
      await app.close();
    },
  };
}
