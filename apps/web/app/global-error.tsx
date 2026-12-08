"use client";

import "./globals.css";

// Last-resort page when the root layout itself fails.
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en">
      <body>
        <main id="main" className="container error-page">
          <h1>Atlinky could not load</h1>
          <p className="muted">Please refresh the page. If it still fails, try again later.</p>
          <button type="button" className="btn btn-primary" onClick={() => reset()}>
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
