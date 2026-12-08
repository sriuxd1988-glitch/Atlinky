// Small client helper for calling the API through the same-origin /api proxy.
export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  error: string | null;
}

export async function api<T = unknown>(
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<ApiResult<T>> {
  try {
    const res = await fetch(`/api${path}`, {
      method: init.method ?? (init.body === undefined ? "GET" : "POST"),
      credentials: "same-origin",
      headers: init.body === undefined ? undefined : { "Content-Type": "application/json" },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
    const text = await res.text();
    const json = text ? JSON.parse(text) : null;
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        data: null,
        error: json?.message ?? "Something went wrong. Try again.",
      };
    }
    return { ok: true, status: res.status, data: json as T, error: null };
  } catch {
    return {
      ok: false,
      status: 0,
      data: null,
      error: "Could not reach the server. Check your connection.",
    };
  }
}

export interface PublicUser {
  id: string;
  email: string;
  role: "user" | "admin";
  emailVerified: boolean;
  plan: { id: string; name: string; monthlyLinkLimit: number | null; historyDays: number };
}

export interface PublicLink {
  id: string;
  slug: string;
  shortUrl: string;
  targetUrl: string;
  status: "active" | "disabled" | "flagged";
  createdAt: string;
  clicks: number;
}
