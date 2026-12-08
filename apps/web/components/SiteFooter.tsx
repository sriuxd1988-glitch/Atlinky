import Link from "next/link";
import { Logo } from "./Logo";
import { NAV_LINKS, SITE } from "@/lib/site";

export function SiteFooter() {
  const year = new Date().getFullYear();
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div>
          <div className="brand">
            <Logo />
            <span>{SITE.name}</span>
          </div>
          <p className="muted small">{SITE.tagline}</p>
        </div>
        <nav aria-label="Footer">
          <h2 className="footer-title">Product</h2>
          <ul>
            {NAV_LINKS.map((link) => (
              <li key={link.href}>
                <Link href={link.href}>{link.label}</Link>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label="Legal">
          <h2 className="footer-title">Company</h2>
          <ul>
            <li>
              <Link href="/docs#support">Support</Link>
            </li>
            <li>
              <Link href="/docs#privacy">Privacy</Link>
            </li>
            <li>
              <Link href="/docs#terms">Terms</Link>
            </li>
          </ul>
        </nav>
      </div>
      <div className="container muted small footer-bottom">
        © {year} {SITE.name}. All rights reserved.
      </div>
    </footer>
  );
}
