"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Alert } from "@/components/AuthForm";
import {
  BreakdownCard,
  ClicksChart,
  Stat,
  type Breakdown,
  type SeriesPoint,
} from "@/components/Analytics";
import { api } from "@/lib/api";

interface AnalyticsData {
  link: {
    id: string;
    slug: string;
    shortUrl: string;
    targetUrl: string;
    createdAt: string;
    clicks: number;
  };
  range: { days: number; requestedDays: number; limitedByPlan: boolean; historyDays: number };
  totals: { clicks: number };
  series: SeriesPoint[];
  countries: Breakdown[];
  devices: Breakdown[];
  referrers: Breakdown[];
}

const RANGES = [1, 7, 30, 90, 365] as const;

const DEVICE_LABELS: Record<string, string> = {
  mobile: "Mobile",
  tablet: "Tablet",
  desktop: "Desktop",
  bot: "Bots and previews",
  unknown: "Unknown",
};

export default function LinkDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const [range, setRange] = useState<(typeof RANGES)[number]>(7);
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await api<AnalyticsData>(`/links/${id}/analytics?range=${range}`);
    if (res.ok && res.data) {
      setData(res.data);
      setError(null);
    } else {
      setError(res.status === 401 ? "Your session has ended. Log in again." : res.error);
    }
    setLoading(false);
  }, [id, range]);

  useEffect(() => {
    load();
  }, [load]);

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  if (error && !data) {
    return (
      <>
        <Alert kind="error">{error}</Alert>
        <Link href="/dashboard" className="btn btn-ghost">
          Back to your links
        </Link>
      </>
    );
  }
  if (!data) {
    return <p className="muted">Loading analytics…</p>;
  }

  const { link } = data;
  const qrSrc = `/api/links/${link.id}/qr?format=svg`;

  return (
    <>
      <p>
        <Link href="/dashboard" className="muted small">
          ← All links
        </Link>
      </p>
      <div className="dash-head">
        <div className="detail-title">
          <h1 className="dash-title">
            <a href={link.shortUrl} target="_blank" rel="noopener noreferrer">
              {link.shortUrl.replace(/^https?:\/\//, "")}
            </a>
          </h1>
          <p className="muted link-target" title={link.targetUrl}>
            → {link.targetUrl}
          </p>
        </div>
        <button type="button" className="btn btn-ghost" onClick={() => copy(link.shortUrl)}>
          {copied ? "Copied" : "Copy link"}
        </button>
      </div>

      {error && <Alert kind="error">{error}</Alert>}

      <div className="stats-row">
        <section className="card stat-card">
          <Stat
            label={`clicks in the last ${data.range.days} day${data.range.days === 1 ? "" : "s"}`}
            value={data.totals.clicks}
          />
        </section>
        <section className="card stat-card">
          <Stat label="clicks all time" value={link.clicks} />
        </section>
      </div>

      <div className="range-row" role="group" aria-label="Date range">
        {RANGES.map((r) => (
          <button
            key={r}
            type="button"
            className={`range-btn${range === r ? " active" : ""}`}
            aria-pressed={range === r}
            onClick={() => setRange(r)}
          >
            {r === 1 ? "24 hours" : r === 365 ? "1 year" : `${r} days`}
          </button>
        ))}
        {loading && <span className="muted small">Updating…</span>}
      </div>
      {data.range.limitedByPlan && (
        <p className="muted small">
          The Free plan shows the last {data.range.historyDays} days of click history.
        </p>
      )}

      <section className="card chart-card" aria-labelledby="chart-heading">
        <h2 id="chart-heading" className="card-title">
          Clicks per day
        </h2>
        <ClicksChart series={data.series} />
      </section>

      <div className="breakdown-grid">
        <BreakdownCard
          title="Countries"
          rows={data.countries}
          total={data.totals.clicks}
          emptyText="No country data yet."
          labelFor={(c) => (c === "unknown" ? "Unknown" : c)}
        />
        <BreakdownCard
          title="Devices"
          rows={data.devices}
          total={data.totals.clicks}
          emptyText="No device data yet."
          labelFor={(d) => DEVICE_LABELS[d] ?? d}
        />
        <BreakdownCard
          title="Referrers"
          rows={data.referrers}
          total={data.totals.clicks}
          emptyText="No referrer data yet."
          labelFor={(r) => (r === "direct" ? "Direct or unknown" : r)}
        />
      </div>

      <section className="card qr-panel" aria-labelledby="qr-heading">
        <h2 id="qr-heading" className="card-title">
          QR code
        </h2>
        <div className="qr-panel-body">
          <img
            src={qrSrc}
            alt={`QR code for ${link.shortUrl}`}
            width={180}
            height={180}
            className="qr-preview"
          />
          <div>
            <p className="muted small">Scans open {link.shortUrl.replace(/^https?:\/\//, "")}.</p>
            <div className="btn-row">
              <a
                className="btn btn-primary btn-sm"
                href={`/api/links/${link.id}/qr?format=png&download=1`}
              >
                Download PNG
              </a>
              <a
                className="btn btn-ghost btn-sm"
                href={`/api/links/${link.id}/qr?format=svg&download=1`}
              >
                Download SVG
              </a>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
