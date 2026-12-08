"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert } from "@/components/AuthForm";
import { api } from "@/lib/api";

interface Report {
  id: string;
  reason: string;
  status: "open" | "resolved";
  createdAt: string;
  resolvedAt: string | null;
  slug: string;
  targetUrl: string;
  linkStatus: "active" | "disabled" | "flagged";
  reportCount: number;
}

export default function AdminReportsPage() {
  const [tab, setTab] = useState<"open" | "resolved">("open");
  const [reports, setReports] = useState<Report[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async (which: "open" | "resolved") => {
    const res = await api<{ reports: Report[] }>(`/admin/reports?status=${which}`);
    if (res.ok && res.data) {
      setReports(res.data.reports);
      setError(null);
    } else {
      setError(res.error);
    }
  }, []);

  useEffect(() => {
    load(tab);
  }, [load, tab]);

  async function resolve(report: Report, action: "dismiss" | "disable_link") {
    setNotice(null);
    const res = await api(`/admin/reports/${report.id}/resolve`, {
      method: "POST",
      body: { action },
    });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setNotice(
      action === "disable_link"
        ? `Disabled /r/${report.slug} and closed its reports.`
        : `Dismissed the reports for /r/${report.slug}.`,
    );
    await load(tab);
  }

  return (
    <>
      <h1>Abuse reports</h1>
      <div className="admin-nav" role="tablist" aria-label="Report status">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "open"}
          className={`btn btn-sm ${tab === "open" ? "btn-primary" : "btn-ghost"}`}
          onClick={() => setTab("open")}
        >
          Open
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "resolved"}
          className={`btn btn-sm ${tab === "resolved" ? "btn-primary" : "btn-ghost"}`}
          onClick={() => setTab("resolved")}
        >
          Resolved
        </button>
      </div>

      {error && <Alert kind="error">{error}</Alert>}
      {notice && <Alert kind="success">{notice}</Alert>}

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th scope="col">Short link</th>
              <th scope="col">Reason</th>
              <th scope="col">Reports</th>
              <th scope="col">Link status</th>
              <th scope="col">Received</th>
              {tab === "open" && <th scope="col">Action</th>}
            </tr>
          </thead>
          <tbody>
            {reports.map((report) => (
              <tr key={report.id}>
                <td className="wrap">
                  /r/{report.slug}
                  <div className="muted small wrap">{report.targetUrl}</div>
                </td>
                <td>{report.reason}</td>
                <td>{report.reportCount}</td>
                <td>{report.linkStatus}</td>
                <td>{new Date(report.createdAt).toLocaleString()}</td>
                {tab === "open" && (
                  <td>
                    <div className="btn-row">
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => resolve(report, "disable_link")}
                      >
                        Disable link
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => resolve(report, "dismiss")}
                      >
                        Dismiss
                      </button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
            {reports.length === 0 && (
              <tr>
                <td colSpan={tab === "open" ? 6 : 5} className="muted">
                  {tab === "open" ? "No open reports." : "No resolved reports yet."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
