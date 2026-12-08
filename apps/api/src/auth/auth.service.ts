import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import type { Pool } from "pg";
import { PG_POOL } from "../db/db";
import { hashPassword, hashToken, newToken, verifyPassword } from "../common/crypto";
import { ApiError } from "../common/errors";
import { MailService } from "../mail/mail.service";
import { toPublicUser, type PublicUser, type UserRow } from "./auth.types";

const SESSION_DAYS = 30;
const VERIFY_HOURS = 24;
const RESET_HOURS = 1;

@Injectable()
export class AuthService {
  constructor(
    @Inject(PG_POOL) private readonly db: Pool,
    private readonly mail: MailService,
  ) {}

  appUrl(): string {
    return process.env.APP_URL ?? "http://localhost:3000";
  }

  async signup(
    email: string,
    password: string,
  ): Promise<{ user: PublicUser; sessionToken: string }> {
    const existing = await this.db.query("SELECT 1 FROM users WHERE email = $1", [email]);
    if (existing.rowCount) {
      throw new ApiError(
        HttpStatus.CONFLICT,
        "email_taken",
        "An account with that email already exists.",
      );
    }
    const passwordHash = await hashPassword(password);
    const { rows } = await this.db.query<UserRow>(
      "INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING *",
      [email, passwordHash],
    );
    const user = rows[0];
    await this.issueAuthToken(user.id, "verify_email", VERIFY_HOURS);
    const sessionToken = await this.createSession(user.id);
    return { user: toPublicUser(user), sessionToken };
  }

  async login(
    email: string,
    password: string,
  ): Promise<{ user: PublicUser; sessionToken: string }> {
    const { rows } = await this.db.query<UserRow>("SELECT * FROM users WHERE email = $1", [email]);
    const user = rows[0];
    const valid = user ? await verifyPassword(password, user.password_hash) : false;
    if (!user || !valid) {
      throw new ApiError(
        HttpStatus.UNAUTHORIZED,
        "invalid_credentials",
        "Email or password is incorrect.",
      );
    }
    if (user.status === "suspended") {
      throw new ApiError(
        HttpStatus.FORBIDDEN,
        "account_suspended",
        "This account has been suspended.",
      );
    }
    const sessionToken = await this.createSession(user.id);
    return { user: toPublicUser(user), sessionToken };
  }

  async logout(sessionToken: string): Promise<void> {
    await this.db.query("DELETE FROM sessions WHERE token_hash = $1", [hashToken(sessionToken)]);
  }

  // Returns the user for a valid, unexpired session, or null.
  async userForSession(sessionToken: string): Promise<UserRow | null> {
    const { rows } = await this.db.query<UserRow>(
      `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1 AND s.expires_at > now() AND u.status = 'active'`,
      [hashToken(sessionToken)],
    );
    return rows[0] ?? null;
  }

  async verifyEmail(token: string): Promise<void> {
    const row = await this.consumeAuthToken(token, "verify_email");
    await this.db.query(
      "UPDATE users SET email_verified_at = now(), updated_at = now() WHERE id = $1",
      [row.user_id],
    );
  }

  async resendVerification(userId: string): Promise<void> {
    const { rows } = await this.db.query<UserRow>("SELECT * FROM users WHERE id = $1", [userId]);
    const user = rows[0];
    if (!user || user.email_verified_at) return;
    await this.issueAuthToken(user.id, "verify_email", VERIFY_HOURS);
  }

  // Always resolves, so the response never reveals whether an email has an account.
  async forgotPassword(email: string): Promise<void> {
    const { rows } = await this.db.query<UserRow>("SELECT * FROM users WHERE email = $1", [email]);
    if (rows[0]) {
      await this.issueAuthToken(rows[0].id, "reset_password", RESET_HOURS);
    }
  }

  async resetPassword(token: string, password: string): Promise<void> {
    const row = await this.consumeAuthToken(token, "reset_password");
    const passwordHash = await hashPassword(password);
    await this.db.query("UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2", [
      passwordHash,
      row.user_id,
    ]);
    // Sign the user out everywhere after a password reset.
    await this.db.query("DELETE FROM sessions WHERE user_id = $1", [row.user_id]);
  }

  private async createSession(userId: string): Promise<string> {
    const token = newToken();
    await this.db.query(
      "INSERT INTO sessions (user_id, token_hash, expires_at) VALUES ($1, $2, now() + make_interval(days => $3))",
      [userId, hashToken(token), SESSION_DAYS],
    );
    return token;
  }

  private async issueAuthToken(
    userId: string,
    purpose: "verify_email" | "reset_password",
    hours: number,
  ) {
    const token = newToken();
    await this.db.query(
      `INSERT INTO auth_tokens (user_id, purpose, token_hash, expires_at)
       VALUES ($1, $2, $3, now() + make_interval(hours => $4))`,
      [userId, purpose, hashToken(token), hours],
    );
    const { rows } = await this.db.query<{ email: string }>(
      "SELECT email FROM users WHERE id = $1",
      [userId],
    );
    const link =
      purpose === "verify_email"
        ? `${this.appUrl()}/verify-email?token=${token}`
        : `${this.appUrl()}/reset-password?token=${token}`;
    const subject =
      purpose === "verify_email" ? "Confirm your Atlinky email" : "Reset your Atlinky password";
    const text =
      purpose === "verify_email"
        ? `Confirm your email to start creating links:\n${link}\n\nThis link expires in ${VERIFY_HOURS} hours.`
        : `Reset your password using this link:\n${link}\n\nThis link expires in ${RESET_HOURS} hour. If you did not ask for this, ignore this email.`;
    await this.mail.send({ to: rows[0].email, subject, text });
  }

  private async consumeAuthToken(token: string, purpose: "verify_email" | "reset_password") {
    const { rows } = await this.db.query<{ id: string; user_id: string }>(
      `UPDATE auth_tokens SET used_at = now()
       WHERE token_hash = $1 AND purpose = $2 AND used_at IS NULL AND expires_at > now()
       RETURNING id, user_id`,
      [hashToken(token), purpose],
    );
    if (!rows[0]) {
      throw new ApiError(
        HttpStatus.BAD_REQUEST,
        "invalid_token",
        "This link is invalid or has expired.",
      );
    }
    return rows[0];
  }
}
