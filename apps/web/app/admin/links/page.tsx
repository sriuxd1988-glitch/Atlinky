"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Alert } from "@/components/AuthForm";
import { api } from "@/lib/api";

type LinkStatus = "active" | "disabled" | "flagged";

interface AdminLink {
  id: string;
  slug: string;
  shortUrl: string;
  targetUrl: string;
  status: LinkStatus;
  ownerEmail: string;
  clicks: number;
  createdAt: string;
}

export default function AdminLinksPage() {
  const [links, setLinks] = useState<AdminLink[]>([]);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (q: string, st: string, pageNo: number) => {
    setLoading(true);
    const params = new URLSearchParams({ page: String(pageNo) });
    if (q) params.set("q", q);
    if (st) params.set("status", st);
    const res = await api<{ links: AdminLink[] }>(`/admin/links?${params.toString()}`);
    if (res.ok && res.data) {
      setLinks(res.data.links);
      setError(null);
    } else {
      setError(res.error);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load(search, status, page);
  }, [load, search, status, page]);

  function submitSearch(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPage(1);
    setSearch(query.trim());
  }

  async function changeStatus(link: AdminLink, next: LinkStatus) {
    if (next === link.status) return;
    const res = await api(`/admin/links/${link.id}`, { method: "PATCH", body: { status: next } });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    await load(search, status, page);
  }

  return (
    <>
      <h1>Links</h1>
      <form className="admin-toolbar" onSubmit={submitSearch} role="search">
        <label htmlFor="link-search" className="sr-only">
          Search by slug or target URL
        </label>
        <input
          id="link-search"
          type="search"
          placeholder="Search by slug or URL"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <label htmlFor="link-status" className="sr-only">
          Filter by status
        </label>
        <select
          id="link-status"
          value={status}
          onChange={(e) => {
            setPage(1);
            setStatus(e.target.value);
          }}
        >
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="disabled">Disabled</option>
          <option value="flagged">Flagged</option>
        </select>
        <button type="submit" className="btn btn-ghost btn-sm">
          Search
        </button>
      </form>

      {error && <Alert kind="error">{error}</Alert>}

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th scope="col">Short link</th>
              <th scope="col">Destination</th>
              <th scope="col">Owner</th>
              <th scope="col">Clicks</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {links.map((link) => (
              <tr key={link.id}>
                <td className="wrap">{link.shortUrl}</td>
                <td className="wrap">{link.targetUrl}</td>
                <td className="wrap">{link.ownerEmail}</td>
                <td>{link.clicks}</td>
                <td>
                  <label htmlFor={`status-${link.id}`} className="sr-only">
                    Status for {link.slug}
                  </label>
                  <select
                    id={`status-${link.id}`}
                    value={link.status}
                    onChange={(e) => changeStatus(link, e.target.value as LinkStatus)}
                  >
                    <option value="active">Active</option>
                    <option value="disabled">Disabled</option>
                    <option value="flagged">Flagged</option>
                  </select>
                </td>
              </tr>
            ))}
            {!loading && links.length === 0 && (
              <tr>
                <td colSpan={5} className="muted">
                  No links match these filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <nav className="pager" aria-label="Links pages">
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
          disabled={links.length < 50 || loading}
          onClick={() => setPage((p) => p + 1)}
        >
          Next
        </button>
      </nav>
    </>
  );
}
