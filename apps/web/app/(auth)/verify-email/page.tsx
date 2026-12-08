"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { Alert } from "@/components/AuthForm";
import { api } from "@/lib/api";

function VerifyEmail() {
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const [state, setState] = useState<"working" | "done" | "failed">("working");
  const [message, setMessage] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    // Guards against React Strict Mode running the effect twice, which would reuse the token.
    if (started.current) return;
    started.current = true;
    if (!token) {
      setState("failed");
      setMessage("This link is missing its token.");
      return;
    }
    api("/auth/verify-email", { body: { token } }).then((res) => {
      if (res.ok) {
        setState("done");
      } else {
        setState("failed");
        setMessage(res.error);
      }
    });
  }, [token]);

  return (
    <>
      <h1 className="auth-title">Confirm your email</h1>
      {state === "working" && <p className="muted">Checking your link…</p>}
      {state === "done" && (
        <>
          <Alert kind="success">Your email is confirmed. You can create links now.</Alert>
          <Link href="/dashboard" className="btn btn-primary btn-block">
            Go to dashboard
          </Link>
        </>
      )}
      {state === "failed" && (
        <>
          <Alert kind="error">{message}</Alert>
          <p className="muted">Log in and use “Resend confirmation” on your dashboard.</p>
          <Link href="/login" className="btn btn-ghost btn-block">
            Log in
          </Link>
        </>
      )}
    </>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={null}>
      <VerifyEmail />
    </Suspense>
  );
}
