import Link from "next/link";
import { Logo } from "@/components/Logo";
import { SITE } from "@/lib/site";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main id="main" className="auth-page">
      <Link href="/" className="brand auth-brand" aria-label={`${SITE.name} home`}>
        <Logo />
        <span>{SITE.name}</span>
      </Link>
      <div className="auth-card">{children}</div>
    </main>
  );
}
