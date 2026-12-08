import Link from "next/link";
import { Logo } from "@/components/Logo";
import { SITE } from "@/lib/site";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="container app-header-inner">
          <Link href="/dashboard" className="brand" aria-label={`${SITE.name} dashboard`}>
            <Logo />
            <span>{SITE.name}</span>
          </Link>
          <nav aria-label="Dashboard" className="app-nav">
            <Link href="/dashboard">Links</Link>
            <Link href="/dashboard/billing">Billing</Link>
          </nav>
        </div>
      </header>
      <main id="main" className="container app-main">
        {children}
      </main>
    </div>
  );
}
