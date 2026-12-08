import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import type { Pool } from "pg";
import type { CreateLinkInput } from "@atlinky/shared";
import { PG_POOL } from "../db/db";
import { ApiError } from "../common/errors";
import type { PublicUser } from "../auth/auth.types";
import { randomSlug } from "./slug";

export interface LinkRow {
  id: string;
  slug: string;
  target_url: string;
  status: "active" | "disabled" | "flagged";
  created_at: Date;
}

export interface PublicLink {
  id: string;
  slug: string;
  shortUrl: string;
  targetUrl: string;
  status: LinkRow["status"];
  createdAt: string;
  clicks: number;
}

export function shortLinkBase(): string {
  return process.env.SHORT_LINK_BASE ?? "http://localhost:3000/r";
}

export function toPublicLink(row: LinkRow & { clicks?: number }): PublicLink {
  return {
    id: row.id,
    slug: row.slug,
    shortUrl: `${shortLinkBase()}/${row.slug}`,
    targetUrl: row.target_url,
    status: row.status,
    createdAt: row.created_at.toISOString(),
    clicks: row.clicks ?? 0,
  };
}

@Injectable()
export class LinksService {
  constructor(@Inject(PG_POOL) private readonly db: Pool) {}

  // Links created this calendar month, used against the plan limit.
  async monthlyUsage(userId: string): Promise<number> {
    const { rows } = await this.db.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM links
       WHERE user_id = $1 AND created_at >= date_trunc('month', now())`,
      [userId],
    );
    return Number(rows[0].n);
  }

  async listForUser(user: PublicUser) {
    const { rows } = await this.db.query<LinkRow & { clicks: number }>(
      `SELECT l.id, l.slug, l.target_url, l.status, l.created_at,
              (SELECT count(*)::int FROM clicks c WHERE c.link_id = l.id) AS clicks
       FROM links l WHERE l.user_id = $1 ORDER BY l.created_at DESC LIMIT 200`,
      [user.id],
    );
    const used = await this.monthlyUsage(user.id);
    return {
      links: rows.map(toPublicLink),
      usage: { used, limit: user.plan.monthlyLinkLimit, period: "month" as const },
    };
  }

  async create(user: PublicUser, input: CreateLinkInput): Promise<PublicLink> {
    if (!user.emailVerified) {
      throw new ApiError(
        HttpStatus.FORBIDDEN,
        "email_not_verified",
        "Confirm your email address before creating links.",
      );
    }
    const limit = user.plan.monthlyLinkLimit;
    if (limit !== null && (await this.monthlyUsage(user.id)) >= limit) {
      throw new ApiError(
        HttpStatus.FORBIDDEN,
        "plan_limit_reached",
        `You have reached the ${limit} links per month limit on the ${user.plan.name} plan.`,
      );
    }

    if (input.slug) {
      const row = await this.insert(user.id, input.slug, input.url);
      if (!row) {
        throw new ApiError(HttpStatus.CONFLICT, "slug_taken", "That back-half is already taken.");
      }
      return toPublicLink(row);
    }

    // Random slugs can collide rarely; retry a few times.
    for (let attempt = 0; attempt < 5; attempt++) {
      const row = await this.insert(user.id, randomSlug(), input.url);
      if (row) return toPublicLink(row);
    }
    throw new ApiError(
      HttpStatus.SERVICE_UNAVAILABLE,
      "slug_generation_failed",
      "Please try again.",
    );
  }

  async getOwned(userId: string, linkId: string): Promise<LinkRow> {
    const { rows } = await this.db.query<LinkRow>(
      "SELECT id, slug, target_url, status, created_at FROM links WHERE id = $1 AND user_id = $2",
      [linkId, userId],
    );
    if (!rows[0]) {
      throw new ApiError(HttpStatus.NOT_FOUND, "not_found", "That link does not exist.");
    }
    return rows[0];
  }

  // Returns null when the slug is already taken.
  private async insert(userId: string, slug: string, url: string): Promise<LinkRow | null> {
    const { rows } = await this.db.query<LinkRow>(
      `INSERT INTO links (user_id, slug, target_url) VALUES ($1, $2, $3)
       ON CONFLICT (slug) DO NOTHING
       RETURNING id, slug, target_url, status, created_at`,
      [userId, slug, url],
    );
    return rows[0] ?? null;
  }

  // Phase 2 redirect lookup. Phase 3 adds Redis caching and click tracking here.
  async findActiveBySlug(slug: string): Promise<LinkRow | null> {
    const { rows } = await this.db.query<LinkRow>(
      "SELECT id, slug, target_url, status, created_at FROM links WHERE slug = $1 AND status = 'active'",
      [slug.toLowerCase()],
    );
    return rows[0] ?? null;
  }
}
