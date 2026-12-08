import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Features",
  description:
    "Short links, custom back-halves, QR codes, click analytics, and admin controls in Atlinky.",
};

const GROUPS = [
  {
    id: "links",
    title: "Short links",
    items: [
      "Shorten long URLs in one step",
      "Custom back-halves for memorable links",
      "Edit the destination without changing the short link",
      "Disable a link at any time",
    ],
  },
  {
    id: "qr",
    title: "QR codes",
    items: [
      "A QR code for every short link",
      "Download as PNG or SVG",
      "Simple colour and size options",
    ],
  },
  {
    id: "analytics",
    title: "Click analytics",
    items: [
      "Clicks over time with date ranges",
      "Top countries and devices",
      "Referrer sources",
      "Longer history on paid plans",
    ],
  },
  {
    id: "admin",
    title: "Admin and safety",
    items: [
      "User management with suspend and restore",
      "Report and review flagged links",
      "Audit log of admin actions",
      "Rate limits to prevent abuse",
    ],
  },
];

export default function FeaturesPage() {
  return (
    <>
      <section className="page-hero">
        <div className="container">
          <p className="eyebrow">Features</p>
          <h1>Short links with the data to back them up</h1>
          <p className="lead">
            Everything Atlinky does, from the first link to the detailed reports.
          </p>
        </div>
      </section>
      <section style={{ paddingTop: 24 }}>
        <div className="container cards">
          {GROUPS.map((g) => (
            <article className="card" id={g.id} key={g.id}>
              <h2 style={{ fontSize: "1.3rem" }}>{g.title}</h2>
              <ul className="muted" style={{ paddingLeft: 20, margin: 0 }}>
                {g.items.map((item) => (
                  <li key={item} style={{ marginBottom: 6 }}>
                    {item}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>
      <section className="cta-band">
        <div className="container">
          <div className="btn-row">
            <Link href="/pricing" className="btn btn-primary">
              Compare plans
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
