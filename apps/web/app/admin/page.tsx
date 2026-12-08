"use client";

import { useEffect, useState } from "react";
import { Alert } from "@/components/AuthForm";
import { Stat } from "@/components/Analytics";
import { api } from "@/lib/api";

interface Metrics {
  usersTotal: number;
  signups7d: number;
  usersSuspended: number;
  proUsers: number;
  linksTotal: number;
  linksActive: number;
  clicks24h: number;
  clicks7d: number;
  reportsOpen: number;
}

interface Plan {
  id: string;
  name: string;
  monthlyLinkLimit: number | null;
  historyDays: number;
  users: number;
}

export default function AdminOverviewPage() {
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const [m, p] = await Promise.all([
        api<Metrics>("/admin/metrics"),
        api<{ plans: Plan[] }>("/admin/plans"),
      ]);
      if (!m.ok || !m.data) {
        setError(m.error ?? "Could not load metrics.");
        return;
      }
      setMetrics(m.data);
      if (p.ok && p.data) setPlans(p.data.plans);
    })();
  }, []);

  if (error) return <Alert kind="error">{error}</Alert>;
  if (!metrics) return <p className="muted">Loading metrics…</p>;

  return (
    <>
      <h1>Overview</h1>
      <div className="stats-row">
        <Stat label="Users" value={metrics.usersTotal} />
        <Stat label="Signups, last 7 days" value={metrics.signups7d} />
        <Stat label="Pro users" value={metrics.proUsers} />
        <Stat label="Suspended users" value={metrics.usersSuspended} />
        <Stat label="Links" value={metrics.linksTotal} />
        <Stat label="Active links" value={metrics.linksActive} />
        <Stat label="Clicks, last 24 hours" value={metrics.clicks24h} />
        <Stat label="Clicks, last 7 days" value={metrics.clicks7d} />
        <Stat label="Open abuse reports" value={metrics.reportsOpen} />
      </div>

      <h2>Plans</h2>
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th scope="col">Plan</th>
              <th scope="col">Links per month</th>
              <th scope="col">Click history</th>
              <th scope="col">Users</th>
            </tr>
          </thead>
          <tbody>
            {plans.map((plan) => (
              <tr key={plan.id}>
                <td>{plan.name}</td>
                <td>{plan.monthlyLinkLimit ?? "Unlimited"}</td>
                <td>{plan.historyDays} days</td>
                <td>{plan.users}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small">
        Plans are read-only here. Pro is granted only through Stripe billing.
      </p>
    </>
  );
}
