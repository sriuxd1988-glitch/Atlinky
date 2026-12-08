import { planById } from "@atlinky/shared";

export interface PublicUser {
  id: string;
  email: string;
  role: "user" | "admin";
  emailVerified: boolean;
  plan: { id: string; name: string; monthlyLinkLimit: number | null; historyDays: number };
}

export interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  role: "user" | "admin";
  status: "active" | "suspended";
  plan_id: string;
  email_verified_at: Date | null;
}

export function toPublicUser(row: UserRow): PublicUser {
  const plan = planById(row.plan_id);
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    emailVerified: row.email_verified_at !== null,
    plan: {
      id: plan.id,
      name: plan.name,
      monthlyLinkLimit: plan.monthlyLinkLimit,
      historyDays: plan.historyDays,
    },
  };
}
