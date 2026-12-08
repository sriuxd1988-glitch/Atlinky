"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Field, FormShell } from "@/components/AuthForm";
import { api, type PublicUser } from "@/lib/api";

export default function SignupPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setError(null);
    const res = await api<{ user: PublicUser }>("/auth/signup", { body: { email, password } });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    router.push("/dashboard");
  }

  return (
    <>
      <h1 className="auth-title">Create your account</h1>
      <p className="muted">Start free. No credit card needed.</p>
      {error && <Alert kind="error">{error}</Alert>}
      <FormShell onSubmit={submit} submitLabel="Create account" busyLabel="Creating account…">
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
          autoComplete="new-password"
          hint="At least 10 characters."
        />
      </FormShell>
      <p className="muted small auth-foot">
        Already have an account? <Link href="/login">Log in</Link>
      </p>
    </>
  );
}
