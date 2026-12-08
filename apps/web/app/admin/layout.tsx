import Link from "next/link";
import { AdminGate } from "@/components/AdminGate";
import { Logo } from "@/components/Logo";
import { SITE } from "@/lib/site";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="container app-header-inner">
          <Link href="/admin" className="brand" aria-label={`${SITE.name} admin`}>
            <Logo />
            <span>{SITE.name} admin</span>
          </Link>
          <nav aria-label="Admin" className="app-nav">
            <Link href="/admin">Overview</Link>
            <Link href="/admin/users">Users</Link>
            <Link href="/admin/links">Links</Link>
            <Link href="/admin/reports">Reports</Link>
            <Link href="/admin/audit">Audit log</Link>
          </nav>
        </div>
      </header>
      <main id="main" className="container app-main">
        <AdminGate>{children}</AdminGate>
      </main>
    </div>
  );
}
