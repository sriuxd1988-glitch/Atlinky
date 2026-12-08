"use client";

import Link from "next/link";
import { useEffect } from "react";

// Shown when a page throws while rendering. The details are logged, never shown to visitors.
export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main id="main" className="container error-page">
      <p className="eyebrow">Something went wrong</p>
      <h1>This page could not load</h1>
      <p className="muted">Try again. If the problem continues, come back in a few minutes.</p>
      <div className="btn-row">
        <button type="button" className="btn btn-primary" onClick={() => reset()}>
          Try again
        </button>
        <Link href="/" className="btn btn-ghost">
          Go to home
        </Link>
      </div>
    </main>
  );
}
