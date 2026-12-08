import { Inject, Injectable } from "@nestjs/common";
import type { Pool } from "pg";
import { PG_POOL } from "../db/db";

export interface AuditEntry {
  actorId: string;
  action: string;
  targetType: "user" | "link" | "report";
  targetId: string;
  detail?: Record<string, unknown>;
}

// Every admin change writes one row here. Rows are never edited or deleted by the app.
@Injectable()
export class AuditService {
  constructor(@Inject(PG_POOL) private readonly db: Pool) {}

  async record(entry: AuditEntry): Promise<void> {
    await this.db.query(
      `INSERT INTO audit_logs (actor_id, action, target_type, target_id, detail)
       VALUES ($1, $2, $3, $4, $5)`,
      [entry.actorId, entry.action, entry.targetType, entry.targetId, entry.detail ?? {}],
    );
  }
}
