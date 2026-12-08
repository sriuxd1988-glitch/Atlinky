"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Alert } from "@/components/AuthForm";
import { api, type PublicUser } from "@/lib/api";

// Client-side convenience only. The API enforces admin rights on every request.
export function AdminGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [state, setState] = useState<"loading" | "allowed" | "denied">("loading");

  useEffect(() => {
    (async () => {
      const me = await api<{ user: PublicUser }>("/auth/me");
      if (me.status === 401) {
        router.replace("/login?next=/admin");
        return;
      }
      setState(me.ok && me.data?.user.role === "admin" ? "allowed" : "denied");
    })();
  }, [router]);

  if (state === "loading") return <p className="muted">Checking access…</p>;
  if (state === "denied") {
    return (
      <>
        <Alert kind="error">This area is for Atlinky administrators.</Alert>
        <p>
          <Link href="/dashboard">Back to your links</Link>
        </p>
      </>
    );
  }
  return <>{children}</>;
}
