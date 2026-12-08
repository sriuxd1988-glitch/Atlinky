"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Alert } from "@/components/AuthForm";
import { api, type PublicUser } from "@/lib/api";

interface BillingStatus {
  plan: { id: string; name: string };
  billingConfigured: boolean;
  subscription: {
    interval: "month" | "year";
    status: string;
    currentPeriodEnd: string | null;
    cancelAtPeriodEnd: boolean;
  } | null;
}

function BillingPage() {
  const router = useRouter();
  const params = useSearchParams();
  const checkout = params.get("checkout");
  const [user, setUser] = useState<PublicUser | null>(null);
  const [status, setStatus] = useState<BillingStatus | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const me = await api<{ user: PublicUser }>("/auth/me");
      if (me.status === 401) {
        router.replace("/login?next=/dashboard/billing");
        return;
      }
      if (!me.ok || !me.data) {
        setError(me.error);
        return;
      }
      setUser(me.data.user);

      // After checkout, Stripe's webhook can arrive a few seconds later. Poll for the new plan.
      const wantPro = checkout === "success";
      for (let attempt = 0; attempt < 10; attempt++) {
        const res = await api<BillingStatus>("/billing/status");
        if (cancelled) return;
        if (res.ok && res.data) {
          setStatus(res.data);
          if (!wantPro || res.data.plan.id === "pro") break;
        }
        await new Promise((r) => setTimeout(r, 2000));
      }
      if (wantPro) setMessage("Payment received. Your plan updates in a few seconds.");
      if (checkout === "cancelled")
        setMessage("Checkout was cancelled. You have not been charged.");
      const refreshed = await api<{ user: PublicUser }>("/auth/me");
      if (!cancelled && refreshed.ok && refreshed.data) setUser(refreshed.data.user);
    })();
    return () => {
      cancelled = true;
    };
  }, [router, checkout]);

  async function startCheckout(interval: "month" | "year") {
    setBusy(true);
    setError(null);
    const res = await api<{ url: string }>("/billing/checkout", { body: { interval } });
    if (!res.ok || !res.data) {
      setBusy(false);
      setError(res.error);
      return;
    }
    window.location.assign(res.data.url);
  }

  async function openPortal() {
    setBusy(true);
    setError(null);
    const res = await api<{ url: string }>("/billing/portal", { method: "POST" });
    if (!res.ok || !res.data) {
      setBusy(false);
      setError(res.error);
      return;
    }
    window.location.assign(res.data.url);
  }

  if (!user || !status) {
    return error ? <Alert kind="error">{error}</Alert> : <p className="muted">Loading billing…</p>;
  }

  const isPro = status.plan.id === "pro";
  const sub = status.subscription;
  const renews = sub?.currentPeriodEnd ? new Date(sub.currentPeriodEnd).toLocaleDateString() : null;

  return (
    <>
      <p>
        <Link href="/dashboard" className="muted small">
          ← All links
        </Link>
      </p>
      <h1 className="dash-title">Billing</h1>
      <p className="muted small">Signed in as {user.email}</p>

      {message && <Alert kind="success">{message}</Alert>}
      {checkout === "cancelled" && !message && <Alert kind="info">Checkout was cancelled.</Alert>}
      {error && <Alert kind="error">{error}</Alert>}
      {!user.emailVerified && (
        <Alert kind="info">Confirm your email on the dashboard before upgrading.</Alert>
      )}
      {!status.billingConfigured && (
        <Alert kind="info">Billing is not set up on this server yet.</Alert>
      )}

      <section className="card billing-card" aria-labelledby="plan-heading">
        <h2 id="plan-heading" className="card-title">
          Your plan: {status.plan.name}
        </h2>
        {isPro ? (
          <ul className="muted billing-facts">
            <li>Unlimited short links</li>
            <li>One year of click history</li>
            {sub && <li>Billed {sub.interval === "year" ? "yearly" : "monthly"}</li>}
            {sub && <li>Status: {sub.status.replace("_", " ")}</li>}
            {renews && (
              <li>
                {sub?.cancelAtPeriodEnd ? "Pro ends on" : "Renews on"} {renews}
              </li>
            )}
          </ul>
        ) : (
          <ul className="muted billing-facts">
            <li>25 short links per month</li>
            <li>7 days of click history</li>
          </ul>
        )}

        {isPro ? (
          <>
            <p className="muted small">
              Change to yearly billing, update your card, see invoices, or cancel in the Stripe
              billing portal. Cancelling keeps Pro until the end of the period you have paid for.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={openPortal}
              disabled={busy || !status.billingConfigured}
            >
              {busy ? "Opening…" : "Manage billing"}
            </button>
          </>
        ) : (
          <div className="btn-row">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => startCheckout("month")}
              disabled={busy || !user.emailVerified || !status.billingConfigured}
            >
              Pro monthly · $9/month
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => startCheckout("year")}
              disabled={busy || !user.emailVerified || !status.billingConfigured}
            >
              Pro yearly · $90/year
            </button>
          </div>
        )}
      </section>
    </>
  );
}

export default function BillingRoute() {
  return (
    <Suspense fallback={null}>
      <BillingPage />
    </Suspense>
  );
}
