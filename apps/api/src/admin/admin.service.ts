import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import type { Pool } from "pg";
import { PG_POOL } from "../db/db";
import { ApiError } from "../common/errors";
import type { PublicUser } from "../auth/auth.types";
import { LinkCache } from "../links/link-cache.service";
import { toPublicLink, type LinkRow } from "../links/links.service";
import { AuditService } from "./audit.service";

const PAGE_SIZE = 50;

export function pageOffset(page: number): number {
  return (page - 1) * PAGE_SIZE;
}

// Escapes LIKE wildcards so a search for "50%" matches literally.
function likeTerm(q: string): string {
  return `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

@Injectable()
export class AdminService {
  constructor(
    @Inject(PG_POOL) private readonly db: Pool,
    private readonly cache: LinkCache,
    private readonly audit: AuditService,
  ) {}

  async metrics() {
    const { rows } = await this.db.query(`
      SELECT
        (SELECT count(*)::int FROM users) AS "usersTotal",
        (SELECT count(*)::int FROM users WHERE created_at >= now() - interval '7 days') AS "signups7d",
        (SELECT count(*)::int FROM users WHERE status = 'suspended') AS "usersSuspended",
        (SELECT count(*)::int FROM users WHERE plan_id = 'pro') AS "proUsers",
        (SELECT count(*)::int FROM links) AS "linksTotal",
        (SELECT count(*)::int FROM links WHERE status = 'active') AS "linksActive",
        (SELECT count(*)::int FROM clicks WHERE occurred_at >= now() - interval '24 hours') AS "clicks24h",
        (SELECT count(*)::int FROM clicks WHERE occurred_at >= now() - interval '7 days') AS "clicks7d",
        (SELECT count(*)::int FROM abuse_reports WHERE status = 'open') AS "reportsOpen"
    `);
    return rows[0];
  }

  async plans() {
    const { rows } = await this.db.query(`
      SELECT p.id, p.name, p.monthly_link_limit AS "monthlyLinkLimit", p.history_days AS "historyDays",
             (SELECT count(*)::int FROM users u WHERE u.plan_id = p.id) AS users
      FROM plans p ORDER BY p.id
    `);
    return { plans: rows };
  }

  async listUsers(q: string | undefined, page: number) {
    const { rows } = await this.db.query(
      `SELECT u.id, u.email, u.role, u.status, u.plan_id AS "planId",
              u.email_verified_at IS NOT NULL AS "emailVerified", u.created_at AS "createdAt",
              (SELECT count(*)::int FROM links l WHERE l.user_id = u.id) AS "linkCount"
       FROM users u
       WHERE ($1::text IS NULL OR u.email ILIKE $1)
       ORDER BY u.created_at DESC
       LIMIT $2 OFFSET $3`,
      [q ? likeTerm(q) : null, PAGE_SIZE, pageOffset(page)],
    );
    return { users: rows, page };
  }

  async setUserStatus(actor: PublicUser, userId: string, status: "active" | "suspended") {
    if (userId === actor.id && status === "suspended") {
      throw new ApiError(
        HttpStatus.BAD_REQUEST,
        "cannot_suspend_self",
        "You cannot suspend your own account.",
      );
    }
    const { rows } = await this.db.query<{ id: string; email: string; status: string }>(
      `UPDATE users SET status = $2, updated_at = now() WHERE id = $1
       RETURNING id, email, status`,
      [userId, status],
    );
    if (!rows[0]) {
      throw new ApiError(HttpStatus.NOT_FOUND, "not_found", "That user does not exist.");
    }
    if (status === "suspended") {
      // Sign the user out everywhere. The session guard also rejects suspended users.
      await this.db.query("DELETE FROM sessions WHERE user_id = $1", [userId]);
    }
    await this.audit.record({
      actorId: actor.id,
      action: status === "suspended" ? "user.suspend" : "user.restore",
      targetType: "user",
      targetId: userId,
      detail: { email: rows[0].email },
    });
    return { user: rows[0] };
  }

  async listLinks(q: string | undefined, status: string | undefined, page: number) {
    const { rows } = await this.db.query<LinkRow & { clicks: number; ownerEmail: string }>(
      `SELECT l.id, l.slug, l.target_url, l.status, l.created_at,
              u.email AS "ownerEmail",
              (SELECT count(*)::int FROM clicks c WHERE c.link_id = l.id) AS clicks
       FROM links l JOIN users u ON u.id = l.user_id
       WHERE ($1::text IS NULL OR l.slug ILIKE $1 OR l.target_url ILIKE $1)
         AND ($2::text IS NULL OR l.status = $2)
       ORDER BY l.created_at DESC
       LIMIT $3 OFFSET $4`,
      [q ? likeTerm(q) : null, status ?? null, PAGE_SIZE, pageOffset(page)],
    );
    return {
      links: rows.map((row) => ({ ...toPublicLink(row), ownerEmail: row.ownerEmail })),
      page,
    };
  }

  async setLinkStatus(actor: PublicUser, linkId: string, status: LinkRow["status"]) {
    // The subquery reads the status before the update, so the audit entry can record both.
    const { rows } = await this.db.query<LinkRow & { previous: string }>(
      `UPDATE links l SET status = $2 FROM (SELECT id, status AS previous FROM links WHERE id = $1) p
       WHERE l.id = p.id
       RETURNING l.id, l.slug, l.target_url, l.status, l.created_at, p.previous`,
      [linkId, status],
    );
    const row = rows[0];
    if (!row) {
      throw new ApiError(HttpStatus.NOT_FOUND, "not_found", "That link does not exist.");
    }
    await this.cache.invalidate(row.slug);
    await this.audit.record({
      actorId: actor.id,
      action: "link.status",
      targetType: "link",
      targetId: linkId,
      detail: { slug: row.slug, from: row.previous, to: status },
    });
    return { link: toPublicLink(row) };
  }

  // Public: anyone can report a short link. The caller decides what to tell the reporter.
  async submitReport(slug: string, reason: string): Promise<void> {
    const { rows } = await this.db.query<{ id: string }>("SELECT id FROM links WHERE slug = $1", [
      slug.toLowerCase(),
    ]);
    if (!rows[0]) {
      throw new ApiError(HttpStatus.NOT_FOUND, "not_found", "That short link does not exist.");
    }
    await this.db.query("INSERT INTO abuse_reports (link_id, reason) VALUES ($1, $2)", [
      rows[0].id,
      reason,
    ]);
  }

  async listReports(status: "open" | "resolved") {
    const { rows } = await this.db.query(
      `SELECT r.id, r.reason, r.status, r.created_at AS "createdAt", r.resolved_at AS "resolvedAt",
              l.id AS "linkId", l.slug, l.target_url AS "targetUrl", l.status AS "linkStatus",
              (SELECT count(*)::int FROM abuse_reports x WHERE x.link_id = l.id) AS "reportCount"
       FROM abuse_reports r JOIN links l ON l.id = r.link_id
       WHERE r.status = $1
       ORDER BY r.created_at DESC
       LIMIT 100`,
      [status],
    );
    return { reports: rows };
  }

  async resolveReport(actor: PublicUser, reportId: string, action: "dismiss" | "disable_link") {
    const { rows } = await this.db.query<{
      id: string;
      status: string;
      link_id: string;
      slug: string;
    }>(
      `SELECT r.id, r.status, r.link_id, l.slug
       FROM abuse_reports r JOIN links l ON l.id = r.link_id WHERE r.id = $1`,
      [reportId],
    );
    const report = rows[0];
    if (!report) {
      throw new ApiError(HttpStatus.NOT_FOUND, "not_found", "That report does not exist.");
    }
    if (report.status !== "open") {
      throw new ApiError(
        HttpStatus.CONFLICT,
        "already_resolved",
        "This report is already resolved.",
      );
    }

    if (action === "disable_link") {
      await this.db.query("UPDATE links SET status = 'disabled' WHERE id = $1", [report.link_id]);
      await this.cache.invalidate(report.slug);
    }
    // Resolving one report closes every open report for the same link.
    await this.db.query(
      `UPDATE abuse_reports SET status = 'resolved', resolved_at = now(), resolved_by = $2
       WHERE link_id = $1 AND status = 'open'`,
      [report.link_id, actor.id],
    );
    await this.audit.record({
      actorId: actor.id,
      action: action === "disable_link" ? "report.resolve_disable" : "report.dismiss",
      targetType: "report",
      targetId: reportId,
      detail: { slug: report.slug },
    });
    return { ok: true };
  }

  async listAudit(page: number) {
    const { rows } = await this.db.query(
      `SELECT a.id, a.action, a.target_type AS "targetType", a.target_id AS "targetId",
              a.detail, a.created_at AS "createdAt", u.email AS "actorEmail"
       FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_id
       ORDER BY a.id DESC
       LIMIT $1 OFFSET $2`,
      [PAGE_SIZE, pageOffset(page)],
    );
    return { entries: rows, page };
  }
}
