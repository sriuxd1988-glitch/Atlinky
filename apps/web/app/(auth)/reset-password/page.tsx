"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Alert, Field, FormShell } from "@/components/AuthForm";
import { api } from "@/lib/api";

function ResetPassword() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setError(null);
    if (password !== confirm) {
      setError("The two passwords do not match.");
      return;
    }
    const res = await api("/auth/reset-password", { body: { token, password } });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    router.push("/login?reset=1");
  }

  if (!token) {
    return (
      <>
        <h1 className="auth-title">Reset your password</h1>
        <Alert kind="error">This reset link is incomplete. Request a new one.</Alert>
        <Link href="/forgot-password" className="btn btn-ghost btn-block">
          Request a new link
        </Link>
      </>
    );
  }

  return (
    <>
      <h1 className="auth-title">Choose a new password</h1>
      {error && <Alert kind="error">{error}</Alert>}
      <FormShell onSubmit={submit} submitLabel="Update password" busyLabel="Updating…">
        <Field
          id="password"
          label="New password"
          type="password"
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          hint="At least 10 characters."
        />
        <Field
          id="confirm"
          label="Confirm new password"
          type="password"
          value={confirm}
          onChange={setConfirm}
          autoComplete="new-password"
        />
      </FormShell>
    </>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPassword />
    </Suspense>
  );
}
