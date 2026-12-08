"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Alert } from "@/components/AuthForm";
import { api, type PublicUser } from "@/lib/api";

interface AdminUser {
  id: string;
  email: string;
  role: "user" | "admin";
  status: "active" | "suspended";
  planId: string;
  emailVerified: boolean;
  createdAt: string;
  linkCount: number;
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [me, setMe] = useState<PublicUser | null>(null);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (q: string, pageNo: number) => {
    setLoading(true);
    const params = new URLSearchParams({ page: String(pageNo) });
    if (q) params.set("q", q);
    const res = await api<{ users: AdminUser[] }>(`/admin/users?${params.toString()}`);
    if (res.ok && res.data) {
      setUsers(res.data.users);
      setError(null);
    } else {
      setError(res.error);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    (async () => {
      const who = await api<{ user: PublicUser }>("/auth/me");
      if (who.ok && who.data) setMe(who.data.user);
    })();
  }, []);

  useEffect(() => {
    load(search, page);
  }, [load, search, page]);

  function submitSearch(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPage(1);
    setSearch(query.trim());
  }

  async function setStatus(user: AdminUser, status: "active" | "suspended") {
    const verb = status === "suspended" ? "suspend" : "restore";
    if (!window.confirm(`${verb} ${user.email}?`)) return;
    const res = await api(`/admin/users/${user.id}`, { method: "PATCH", body: { status } });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    await load(search, page);
  }

  return (
    <>
      <h1>Users</h1>
      <form className="admin-toolbar" onSubmit={submitSearch} role="search">
        <label htmlFor="user-search" className="sr-only">
          Search by email
        </label>
        <input
          id="user-search"
          type="search"
          placeholder="Search by email"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button type="submit" className="btn btn-ghost btn-sm">
          Search
        </button>
      </form>

      {error && <Alert kind="error">{error}</Alert>}

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th scope="col">Email</th>
              <th scope="col">Role</th>
              <th scope="col">Plan</th>
              <th scope="col">Status</th>
              <th scope="col">Links</th>
              <th scope="col">Joined</th>
              <th scope="col">Action</th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => {
              const isMe = me?.id === user.id;
              return (
                <tr key={user.id}>
                  <td className="wrap">
                    {user.email}
                    {!user.emailVerified && <span className="muted small"> (unverified)</span>}
                  </td>
                  <td>{user.role}</td>
                  <td>{user.planId}</td>
                  <td>
                    <span className={`status-pill ${user.status === "suspended" ? "bad" : "ok"}`}>
                      {user.status}
                    </span>
                  </td>
                  <td>{user.linkCount}</td>
                  <td>{new Date(user.createdAt).toLocaleDateString()}</td>
                  <td>
                    {isMe ? (
                      <span className="muted small">You</span>
                    ) : user.status === "active" ? (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setStatus(user, "suspended")}
                      >
                        Suspend
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setStatus(user, "active")}
                      >
                        Restore
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
            {!loading && users.length === 0 && (
              <tr>
                <td colSpan={7} className="muted">
                  No users match this search.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <nav className="pager" aria-label="Users pages">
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
          disabled={users.length < 50 || loading}
          onClick={() => setPage((p) => p + 1)}
        >
          Next
        </button>
      </nav>
    </>
  );
}
