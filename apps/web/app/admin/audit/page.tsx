"use client";

import { useEffect, useState } from "react";
import { Alert } from "@/components/AuthForm";
import { api } from "@/lib/api";

interface AuditEntry {
  id: string;
  action: string;
  targetType: string;
  targetId: string;
  detail: Record<string, unknown>;
  createdAt: string;
  actorEmail: string | null;
}

export default function AdminAuditPage() {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [page, setPage] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const res = await api<{ entries: AuditEntry[] }>(`/admin/audit?page=${page}`);
      if (res.ok && res.data) {
        setEntries(res.data.entries);
        setError(null);
      } else {
        setError(res.error);
      }
      setLoading(false);
    })();
  }, [page]);

  return (
    <>
      <h1>Audit log</h1>
      <p className="muted small">Every admin change is recorded here, newest first.</p>
      {error && <Alert kind="error">{error}</Alert>}

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th scope="col">When</th>
              <th scope="col">Admin</th>
              <th scope="col">Action</th>
              <th scope="col">Target</th>
              <th scope="col">Details</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => (
              <tr key={entry.id}>
                <td>{new Date(entry.createdAt).toLocaleString()}</td>
                <td className="wrap">{entry.actorEmail ?? "Deleted account"}</td>
                <td>{entry.action}</td>
                <td className="wrap">
                  {entry.targetType}: {entry.targetId}
                </td>
                <td className="wrap">{JSON.stringify(entry.detail)}</td>
              </tr>
            ))}
            {!loading && entries.length === 0 && (
              <tr>
                <td colSpan={5} className="muted">
                  No admin actions yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <nav className="pager" aria-label="Audit pages">
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={page <= 1 || loading}
          onClick={() => setPage((p) => Math.max(1, p - 1))}
        >
          Previous
        </button>
        <span className="muted small">Page {page}</span>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={entries.length < 50 || loading}
          onClick={() => setPage((p) => p + 1)}
        >
          Next
        </button>
      </nav>
    </>
  );
}
