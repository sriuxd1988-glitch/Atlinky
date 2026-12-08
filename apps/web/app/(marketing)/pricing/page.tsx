import type { Metadata } from "next";
import Link from "next/link";
import { UpgradeButton } from "@/components/UpgradeButton";

export const metadata: Metadata = {
  title: "Pricing",
  description: "Free and paid plans for Atlinky short links, QR codes, and analytics.",
};

const PLANS = [
  {
    name: "Free",
    price: "$0",
    period: "/month",
    blurb: "For trying things out and personal use.",
    features: [
      "25 short links per month",
      "QR codes for each link",
      "7 days of click history",
      "Basic analytics",
    ],
    cta: "Start free",
    interval: null,
    featured: false,
  },
  {
    name: "Pro",
    price: "$9",
    period: "/month",
    blurb: "For creators and small teams who need more.",
    features: [
      "Unlimited short links",
      "QR codes in PNG and SVG",
      "1 year of click history",
      "Country, device, and referrer reports",
    ],
    cta: "Choose Pro",
    interval: "month" as const,
    featured: true,
  },
  {
    name: "Pro Yearly",
    price: "$90",
    period: "/year",
    blurb: "Pro, billed once a year at a lower monthly cost.",
    features: [
      "Everything in Pro",
      "Save about 17% compared with monthly",
      "Priority email support",
    ],
    cta: "Choose yearly",
    interval: "year" as const,
    featured: false,
  },
];

const FAQ = [
  {
    q: "Can I change plans later?",
    a: "Yes. You can upgrade or downgrade at any time. Changes take effect on your next billing date.",
  },
  {
    q: "Do you store card details?",
    a: "No. Payments are handled by our payment provider, so we never see or store full card numbers.",
  },
  {
    q: "What happens to my links if I downgrade?",
    a: "Your links stay active. New links are limited to your plan, and older click history is kept for the shorter period.",
  },
];

export default function PricingPage() {
  return (
    <>
      <section className="page-hero">
        <div className="container">
          <p className="eyebrow">Pricing</p>
          <h1>Simple plans that grow with you</h1>
          <p className="lead">Start free. Upgrade when you need more links or deeper reports.</p>
        </div>
      </section>
      <section style={{ paddingTop: 24 }}>
        <div className="container pricing-grid">
          {PLANS.map((plan) => (
            <article className={`card plan${plan.featured ? " featured" : ""}`} key={plan.name}>
              {plan.featured && <span className="badge">Most popular</span>}
              <h2 style={{ fontSize: "1.3rem", margin: 0 }}>{plan.name}</h2>
              <p className="muted" style={{ marginTop: 4 }}>
                {plan.blurb}
              </p>
              <div className="price">
                {plan.price} <small>{plan.period}</small>
              </div>
              <ul>
                {plan.features.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
              {plan.interval ? (
                <UpgradeButton interval={plan.interval} label={plan.cta} featured={plan.featured} />
              ) : (
                <Link href="/signup" className="btn btn-ghost btn-block">
                  {plan.cta}
                </Link>
              )}
            </article>
          ))}
        </div>
        <p className="muted small container" style={{ marginTop: 16 }}>
          Prices are placeholders for the launch build and may change before public release.
        </p>
      </section>
      <section className="section-alt">
        <div className="container">
          <h2>Frequently asked questions</h2>
          <div className="faq" style={{ marginTop: 16 }}>
            {FAQ.map((item) => (
              <details key={item.q}>
                <summary>{item.q}</summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
