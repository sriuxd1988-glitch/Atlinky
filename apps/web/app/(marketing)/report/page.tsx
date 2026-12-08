"use client";

import { useState } from "react";
import { Alert, FormShell } from "@/components/AuthForm";
import { SITE } from "@/lib/site";
import { api } from "@/lib/api";

export default function ReportPage() {
  const [slug, setSlug] = useState("");
  const [reason, setReason] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setError(null);
    const res = await api("/reports", { body: { slug: slug.trim(), reason: reason.trim() } });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setDone(true);
  }

  return (
    <>
      <h1 className="auth-title">Report a link</h1>
      <p className="muted">
        See a short link that leads to spam, phishing or malware? Tell us which link and why. Our
        team reviews every report. Reports from {SITE.name} users do not reveal who sent them.
      </p>

      {done ? (
        <Alert kind="success">Thanks. Our team will review this link.</Alert>
      ) : (
        <>
          {error && <Alert kind="error">{error}</Alert>}
          <FormShell onSubmit={submit} submitLabel="Send report" busyLabel="Sending…">
            <div className="field">
              <label htmlFor="slug">Short link back-half</label>
              <input
                id="slug"
                name="slug"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="for example: spring-sale"
                required
              />
              <p id="slug-hint" className="muted small">
                The part after /r/ in the short link.
              </p>
            </div>
            <div className="field">
              <label htmlFor="reason">Why should we review it?</label>
              <textarea
                id="reason"
                name="reason"
                rows={4}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={500}
                required
              />
            </div>
          </FormShell>
        </>
      )}
    </>
  );
}
