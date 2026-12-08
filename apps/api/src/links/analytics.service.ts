import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import type { Pool } from "pg";
import { PG_POOL } from "../db/db";
import { ApiError } from "../common/errors";
import type { PublicUser } from "../auth/auth.types";
import { shortLinkBase } from "./links.service";

export const RANGE_DAYS = [1, 7, 30, 90, 365] as const;

export interface Breakdown {
  label: string;
  clicks: number;
}

export interface AnalyticsResponse {
  link: {
    id: string;
    slug: string;
    shortUrl: string;
    targetUrl: string;
    createdAt: string;
    clicks: number;
  };
  range: { days: number; requestedDays: number; limitedByPlan: boolean; historyDays: number };
  totals: { clicks: number };
  series: { day: string; clicks: number }[];
  countries: Breakdown[];
  devices: Breakdown[];
  referrers: Breakdown[];
}

// Start of the window: midnight UTC, `days` days ago, counting today as day 1.
export function windowStart(days: number, now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (days - 1)));
}

// Every UTC day in the window, so days without clicks still appear in the chart.
export function dayKeys(days: number, now = new Date()): string[] {
  const start = windowStart(days, now);
  return Array.from({ length: days }, (_, i) =>
    new Date(start.getTime() + i * 86_400_000).toISOString().slice(0, 10),
  );
}

@Injectable()
export class AnalyticsService {
  constructor(@Inject(PG_POOL) private readonly db: Pool) {}

  async forLink(
    user: PublicUser,
    linkId: string,
    requestedDays: number,
  ): Promise<AnalyticsResponse> {
    const { rows: linkRows } = await this.db.query<{
      id: string;
      slug: string;
      target_url: string;
      created_at: Date;
    }>("SELECT id, slug, target_url, created_at FROM links WHERE id = $1 AND user_id = $2", [
      linkId,
      user.id,
    ]);
    const link = linkRows[0];
    if (!link) {
      throw new ApiError(HttpStatus.NOT_FOUND, "not_found", "That link does not exist.");
    }

    const historyDays = user.plan.historyDays;
    const days = Math.min(requestedDays, historyDays);
    const start = windowStart(days);

    const [{ rows: seriesRows }, { rows: countRows }, countries, devices, referrers] =
      await Promise.all([
        this.db.query<{ day: string; clicks: number }>(
          `SELECT to_char(occurred_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day, count(*)::int AS clicks
         FROM clicks WHERE link_id = $1 AND occurred_at >= $2
         GROUP BY 1`,
          [linkId, start],
        ),
        this.db.query<{ clicks: number }>(
          "SELECT count(*)::int AS clicks FROM clicks WHERE link_id = $1",
          [linkId],
        ),
        this.breakdown(linkId, start, "country"),
        this.breakdown(linkId, start, "device"),
        this.breakdown(linkId, start, "referrer"),
      ]);

    const byDay = new Map(seriesRows.map((r) => [r.day, r.clicks]));
    const series = dayKeys(days).map((day) => ({ day, clicks: byDay.get(day) ?? 0 }));
    const totals = series.reduce((sum, p) => sum + p.clicks, 0);

    return {
      link: {
        id: link.id,
        slug: link.slug,
        shortUrl: `${shortLinkBase()}/${link.slug}`,
        targetUrl: link.target_url,
        createdAt: link.created_at.toISOString(),
        clicks: countRows[0].clicks,
      },
      range: { days, requestedDays, limitedByPlan: days < requestedDays, historyDays },
      totals: { clicks: totals },
      series,
      countries,
      devices,
      referrers: referrers,
    };
  }

  // Column names come from a fixed allow-list, never from user input.
  private async breakdown(
    linkId: string,
    start: Date,
    column: "country" | "device" | "referrer",
  ): Promise<Breakdown[]> {
    const { rows } = await this.db.query<Breakdown>(
      `SELECT ${column} AS label, count(*)::int AS clicks
       FROM clicks WHERE link_id = $1 AND occurred_at >= $2
       GROUP BY ${column} ORDER BY clicks DESC, label ASC LIMIT 10`,
      [linkId, start],
    );
    return rows;
  }
}
