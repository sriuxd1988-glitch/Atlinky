"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Alert, Field, FormShell } from "@/components/AuthForm";
import { api, type PublicUser } from "@/lib/api";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next");
  // Only allow same-site relative redirects after login.
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setError(null);
    const res = await api<{ user: PublicUser }>("/auth/login", { body: { email, password } });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    router.push(safeNext);
  }

  return (
    <>
      <h1 className="auth-title">Log in</h1>
      {params.get("reset") === "1" && (
        <Alert kind="success">Your password is updated. Log in with it.</Alert>
      )}
      {error && <Alert kind="error">{error}</Alert>}
      <FormShell onSubmit={submit} submitLabel="Log in" busyLabel="Logging in…">
        <Field
          id="email"
          label="Email"
          type="email"
          value={email}
          onChange={setEmail}
          autoComplete="email"
        />
        <Field
          id="password"
          label="Password"
          type="password"
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
        />
      </FormShell>
      <p className="muted small auth-foot">
        <Link href="/forgot-password">Forgot your password?</Link>
      </p>
      <p className="muted small auth-foot">
        New to Atlinky? <Link href="/signup">Create an account</Link>
      </p>
    </>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
