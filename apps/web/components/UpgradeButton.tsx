"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";

// Starts Stripe Checkout for Pro. Signed-out visitors are sent to sign-up first.
export function UpgradeButton({
  interval,
  label,
  featured,
}: {
  interval: "month" | "year";
  label: string;
  featured?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function go() {
    setBusy(true);
    setError(null);
    const res = await api<{ url: string }>("/billing/checkout", { body: { interval } });
    if (res.status === 401) {
      router.push("/signup");
      return;
    }
    if (!res.ok || !res.data) {
      setBusy(false);
      setError(res.error);
      return;
    }
    window.location.assign(res.data.url);
  }

  return (
    <>
      <button
        type="button"
        className={`btn btn-block ${featured ? "btn-primary" : "btn-ghost"}`}
        onClick={go}
        disabled={busy}
      >
        {busy ? "Opening checkout…" : label}
      </button>
      {error && (
        <p className="alert-inline small" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
