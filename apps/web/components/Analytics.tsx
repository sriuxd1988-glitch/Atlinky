"use client";

import type { ReactNode } from "react";

export interface Breakdown {
  label: string;
  clicks: number;
}

export interface SeriesPoint {
  day: string;
  clicks: number;
}

export function BreakdownCard({
  title,
  rows,
  total,
  labelFor,
  emptyText,
}: {
  title: string;
  rows: Breakdown[];
  total: number;
  labelFor?: (label: string) => string;
  emptyText: string;
}) {
  return (
    <section className="card" aria-label={title}>
      <h3 className="card-title">{title}</h3>
      {rows.length === 0 ? (
        <p className="muted small">{emptyText}</p>
      ) : (
        <ul className="breakdown">
          {rows.map((r) => {
            const pct = total ? Math.round((r.clicks / total) * 100) : 0;
            return (
              <li key={r.label}>
                <div className="breakdown-row">
                  <span>{labelFor ? labelFor(r.label) : r.label}</span>
                  <span className="muted small">
                    {r.clicks} ({pct}%)
                  </span>
                </div>
                <div className="meter meter-thin" aria-hidden="true">
                  <span style={{ width: `${pct}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

// Bar chart drawn as SVG. A visually hidden table gives screen readers the same numbers.
export function ClicksChart({ series }: { series: SeriesPoint[] }) {
  const width = 640;
  const height = 220;
  const pad = { top: 16, right: 12, bottom: 28, left: 36 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const max = Math.max(1, ...series.map((p) => p.clicks));
  const barW = series.length ? innerW / series.length : innerW;
  const total = series.reduce((s, p) => s + p.clicks, 0);

  const ticks = [0, Math.ceil(max / 2), max];

  return (
    <figure className="chart">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Clicks per day: ${total} in ${series.length} days`}
        preserveAspectRatio="xMidYMid meet"
      >
        {ticks.map((t) => {
          const y = pad.top + innerH - (t / max) * innerH;
          return (
            <g key={t}>
              <line x1={pad.left} x2={width - pad.right} y1={y} y2={y} className="grid-line" />
              <text x={pad.left - 6} y={y + 4} textAnchor="end" className="axis-text">
                {t}
              </text>
            </g>
          );
        })}
        {series.map((p, i) => {
          const h = (p.clicks / max) * innerH;
          const x = pad.left + i * barW + barW * 0.15;
          return (
            <rect
              key={p.day}
              x={x}
              y={pad.top + innerH - h}
              width={barW * 0.7}
              height={Math.max(h, p.clicks > 0 ? 2 : 0)}
              rx={3}
              className="bar"
            >
              <title>{`${p.day}: ${p.clicks} clicks`}</title>
            </rect>
          );
        })}
        {series.length > 0 && (
          <>
            <text x={pad.left} y={height - 8} className="axis-text">
              {series[0].day.slice(5)}
            </text>
            <text x={width - pad.right} y={height - 8} textAnchor="end" className="axis-text">
              {series[series.length - 1].day.slice(5)}
            </text>
          </>
        )}
      </svg>
      <table className="sr-only">
        <caption>Clicks per day (UTC)</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">Clicks</th>
          </tr>
        </thead>
        <tbody>
          {series.map((p) => (
            <tr key={p.day}>
              <td>{p.day}</td>
              <td>{p.clicks}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

export function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="stat">
      <div className="stat-value">{value}</div>
      <div className="muted small">{label}</div>
    </div>
  );
}
