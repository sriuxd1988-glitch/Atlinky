"use client";

import Link from "next/link";
import { useState } from "react";
import { Alert, Field, FormShell } from "@/components/AuthForm";
import { api } from "@/lib/api";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setError(null);
    const res = await api("/auth/forgot-password", { body: { email } });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setSent(true);
  }

  return (
    <>
      <h1 className="auth-title">Reset your password</h1>
      {sent ? (
        <Alert kind="success">
          If an account exists for that email, we have sent a reset link. It expires in one hour.
        </Alert>
      ) : (
        <>
          <p className="muted">Enter your email and we will send you a reset link.</p>
          {error && <Alert kind="error">{error}</Alert>}
          <FormShell onSubmit={submit} submitLabel="Send reset link" busyLabel="Sending…">
            <Field
              id="email"
              label="Email"
              type="email"
              value={email}
              onChange={setEmail}
              autoComplete="email"
            />
          </FormShell>
        </>
      )}
      <p className="muted small auth-foot">
        <Link href="/login">Back to log in</Link>
      </p>
    </>
  );
}
