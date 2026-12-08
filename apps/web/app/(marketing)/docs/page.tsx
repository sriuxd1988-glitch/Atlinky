import type { Metadata } from "next";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Docs",
  description: "Getting started with Atlinky, plus support, privacy, and terms.",
};

export default function DocsPage() {
  return (
    <>
      <section className="page-hero">
        <div className="container">
          <p className="eyebrow">Docs</p>
          <h1>Getting started</h1>
          <p className="lead">
            Learn how to create your first short link, add a QR code, and read your reports.
          </p>
          <nav className="doc-nav" aria-label="On this page" style={{ marginTop: 16 }}>
            <a href="#create">Create a link</a>
            <a href="#qr">QR codes</a>
            <a href="#analytics">Analytics</a>
            <a href="#support">Support</a>
            <a href="#privacy">Privacy</a>
            <a href="#terms">Terms</a>
          </nav>
        </div>
      </section>
      <section style={{ paddingTop: 24 }}>
        <div className="container docs-layout">
          <article className="doc-block" id="create">
            <h2>Create a short link</h2>
            <ol className="muted">
              <li>Sign in to your account.</li>
              <li>Paste the long URL you want to shorten.</li>
              <li>
                Optional: enter a custom back-half, such as <code>spring-sale</code>.
              </li>
              <li>
                Copy your new link: <code>{SITE.SHORT_DOMAIN}/spring-sale</code>.
              </li>
            </ol>
          </article>
          <article className="doc-block" id="qr">
            <h2>QR codes</h2>
            <p className="muted">
              Each short link has a QR code. Open the link details and choose PNG or SVG to
              download.
            </p>
          </article>
          <article className="doc-block" id="analytics">
            <h2>Reading analytics</h2>
            <ul>
              <li>Use the date range picker to focus on a period.</li>
              <li>Countries and devices show where your audience is.</li>
              <li>Referrers show which sites send the most clicks.</li>
            </ul>
          </article>
          <article className="doc-block" id="support">
            <h2>Support</h2>
            <p className="muted">
              Need help? Send a message to <strong>support@{SITE.SHORT_DOMAIN}</strong>. Replace
              this address with your real support email before launch.
            </p>
          </article>
          <article className="doc-block" id="privacy">
            <h2>Privacy</h2>
            <p className="muted">
              We collect only what we need to run the service: account details and link click data.
              Click data is used to build your reports. We do not sell personal data. A full privacy
              policy will be published before launch.
            </p>
          </article>
          <article className="doc-block" id="terms">
            <h2>Terms</h2>
            <p className="muted">
              Do not use Atlinky to shorten links to malware, phishing pages, or illegal content. We
              may disable links that break these rules. Full terms will be published before launch.
            </p>
          </article>
        </div>
      </section>
    </>
  );
}
