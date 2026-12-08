import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="container error-page">
        <p className="eyebrow">Error 404</p>
        <h1>We could not find that page</h1>
        <p className="muted">
          The address may be mistyped, or the page may have moved. Head back to the start, or open
          your links.
        </p>
        <div className="btn-row">
          <Link href="/" className="btn btn-primary">
            Go to home
          </Link>
          <Link href="/dashboard" className="btn btn-ghost">
            Open dashboard
          </Link>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
