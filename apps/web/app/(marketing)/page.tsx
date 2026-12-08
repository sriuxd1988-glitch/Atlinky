import Link from "next/link";
import { SITE } from "@/lib/site";

const QR_PATTERN = [
  1, 1, 1, 0, 1, 1, 1, 1, 0, 1, 0, 1, 0, 1, 1, 0, 1, 1, 1, 0, 1, 0, 1, 1, 1, 0, 1, 1, 0, 1, 1, 0, 0,
  0, 1, 0, 1, 1, 1, 1, 0, 0, 1, 0, 1, 0, 0, 1, 1, 1, 0, 0, 1, 1, 0,
];

const FEATURES = [
  {
    title: "Shorten any link",
    text: "Turn long URLs into short links that are easy to read, share, and remember.",
  },
  {
    title: "Custom back-halves",
    text: "Pick a meaningful ending like /spring-sale instead of random characters.",
  },
  {
    title: "QR codes",
    text: "Make a QR code for every link, ready to download for print and packaging.",
  },
  {
    title: "Click analytics",
    text: "See clicks over time, plus where visitors come from, their country, and device.",
  },
  {
    title: "Admin controls",
    text: "Teams and platform admins can manage users, plans, and reported links.",
  },
  {
    title: "Built for speed",
    text: "Redirects are cached so visitors reach the destination without delay.",
  },
];

export default function HomePage() {
  return (
    <>
      <section className="hero">
        <div className="container hero-grid">
          <div>
            <p className="eyebrow">Short links · QR codes · Analytics</p>
            <h1>Make every link count.</h1>
            <p className="lead">
              {SITE.name} shortens your links, creates QR codes for them, and shows you who clicks
              and from where, so you know what works.
            </p>
            <div className="btn-row">
              <Link href="/signup" className="btn btn-primary">
                Start free
              </Link>
              <Link href="/features" className="btn btn-ghost">
                See features
              </Link>
            </div>
            <p className="muted small" style={{ marginTop: 16 }}>
              No credit card needed for the free plan.
            </p>
          </div>

          <div className="link-demo" aria-label="Example of shortened links with click counts">
            <div className="demo-row">
              <div>
                <div className="demo-short">{SITE.SHORT_DOMAIN}/spring-sale</div>
                <div className="demo-long">
                  https://shop.example.com/collections/spring-2027-sale
                </div>
              </div>
              <span className="demo-clicks">1,284 clicks</span>
            </div>
            <div className="demo-row">
              <div>
                <div className="demo-short">{SITE.SHORT_DOMAIN}/menu</div>
                <div className="demo-long">https://cafe.example.com/menu-summer</div>
              </div>
              <span className="demo-clicks">356 clicks</span>
            </div>
            <div className="qr-card">
              <div className="qr" role="img" aria-label="Example QR code">
                {QR_PATTERN.map((on, i) => (
                  <span key={i} className={on ? "on" : undefined} />
                ))}
              </div>
              <div>
                <strong>QR code ready</strong>
                <p className="muted small" style={{ margin: 0 }}>
                  Download as PNG or SVG for print and packaging.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section-alt" aria-labelledby="features-heading">
        <div className="container">
          <div className="section-head">
            <p className="eyebrow">Features</p>
            <h2 id="features-heading">Everything you need to share and measure links</h2>
            <p className="muted">
              Start with the basics and grow into deeper insights as you need them.
            </p>
          </div>
          <div className="cards three">
            {FEATURES.map((f) => (
              <article className="card" key={f.title}>
                <span className="icon-badge" aria-hidden="true">
                  {f.title.charAt(0)}
                </span>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section aria-labelledby="how-heading">
        <div className="container">
          <div className="section-head">
            <p className="eyebrow">How it works</p>
            <h2 id="how-heading">Three steps from long link to tracked link</h2>
          </div>
          <ol className="steps">
            <li>
              <h3>Paste your long URL</h3>
              <p>Drop in any web address. We check it and make it short.</p>
            </li>
            <li>
              <h3>Customize it (optional)</h3>
              <p>Choose a custom back-half and get a QR code for the same link.</p>
            </li>
            <li>
              <h3>Share and watch the clicks</h3>
              <p>Follow clicks by day, country, device, and referrer in one dashboard.</p>
            </li>
          </ol>
        </div>
      </section>

      <section className="section-alt cta-band" aria-labelledby="cta-heading">
        <div className="container">
          <h2 id="cta-heading">Ready to shorten your first link?</h2>
          <p className="lead" style={{ margin: "0 auto" }}>
            Compare plans and pick the one that fits your links and reporting needs.
          </p>
          <div className="btn-row">
            <Link href="/pricing" className="btn btn-primary">
              View pricing
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
