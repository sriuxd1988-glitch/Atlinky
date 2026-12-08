"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Alert, Field } from "@/components/AuthForm";
import { api, type PublicLink, type PublicUser } from "@/lib/api";

interface Usage {
  used: number;
  limit: number | null;
  period: "month";
}

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<PublicUser | null>(null);
  const [links, setLinks] = useState<PublicLink[]>([]);
  const [usage, setUsage] = useState<Usage | null>(null);
  const [loading, setLoading] = useState(true);
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
    (async () => {
      const me = await api<{ user: PublicUser }>("/auth/me");
      if (me.status === 401) {
        router.replace("/login?next=/dashboard");
        return;
      }
      if (!me.ok || !me.data) {
        setLoading(false);
        return;
      }
      setUser(me.data.user);
      const list = await api<{ links: PublicLink[]; usage: Usage }>("/links");
      if (list.ok && list.data) {
        setLinks(list.data.links);
        setUsage(list.data.usage);
      }
      setLoading(false);
    })();
  }, [router]);

  async function logout() {
    await api("/auth/logout", { method: "POST" });
    router.push("/login");
  }

  if (loading) {
    return <p className="muted">Loading your dashboard…</p>;
  }
  if (!user) {
    return (
      <Alert kind="error">We could not load your account. Refresh the page and try again.</Alert>
    );
  }

  return (
    <>
      <div className="dash-head">
        <div>
          <h1 className="dash-title">Your links</h1>
          <p className="muted small">Signed in as {user.email}</p>
        </div>
        <button type="button" className="btn btn-ghost" onClick={logout}>
          Log out
        </button>
      </div>

      {!user.emailVerified && <VerifyBanner onResent={() => undefined} />}

      <div className="dash-grid">
        <CreateLinkForm
          prefix={`${origin}/r/`}
          disabled={!user.emailVerified}
          atLimit={!!usage && usage.limit !== null && usage.used >= usage.limit}
          onCreated={(link) => {
            setLinks((prev) => [link, ...prev]);
            setUsage((u) => (u ? { ...u, used: u.used + 1 } : u));
          }}
        />
        <UsageCard plan={user.plan.name} usage={usage} />
      </div>

      <LinkList links={links} />
    </>
  );
}

function VerifyBanner({ onResent }: { onResent: () => void }) {
  const [state, setState] = useState<"idle" | "sent" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  async function resend() {
    const res = await api("/auth/resend-verification", { method: "POST" });
    if (res.ok) {
      setState("sent");
      onResent();
    } else {
      setState("error");
      setMessage(res.error);
    }
  }

  return (
    <Alert kind="info">
      <strong>Confirm your email to create links.</strong> We sent a link to your inbox.{" "}
      {state === "sent" ? (
        <span>New confirmation email sent.</span>
      ) : (
        <button type="button" className="link-button" onClick={resend}>
          Resend confirmation
        </button>
      )}
      {state === "error" && message && <span className="alert-inline"> {message}</span>}
    </Alert>
  );
}

function CreateLinkForm({
  prefix,
  disabled,
  atLimit,
  onCreated,
}: {
  prefix: string;
  disabled: boolean;
  atLimit: boolean;
  onCreated: (link: PublicLink) => void;
}) {
  const [url, setUrl] = useState("");
  const [slug, setSlug] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<PublicLink | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setCreated(null);
    const body: { url: string; slug?: string } = { url };
    if (slug.trim()) body.slug = slug.trim();
    const res = await api<{ link: PublicLink }>("/links", { body });
    setBusy(false);
    if (!res.ok || !res.data) {
      setError(res.error);
      return;
    }
    setCreated(res.data.link);
    onCreated(res.data.link);
    setUrl("");
    setSlug("");
  }

  return (
    <section className="card" aria-labelledby="create-heading">
      <h2 id="create-heading" className="card-title">
        Shorten a link
      </h2>
      {error && <Alert kind="error">{error}</Alert>}
      {created && (
        <Alert kind="success">
          Your link is ready:{" "}
          <a href={created.shortUrl} target="_blank" rel="noopener noreferrer">
            {created.shortUrl.replace(/^https?:\/\//, "")}
          </a>
        </Alert>
      )}
      <form onSubmit={submit} noValidate>
        <Field
          id="url"
          label="Long URL"
          type="url"
          value={url}
          onChange={setUrl}
          autoComplete="off"
          hint="Start with https:// and paste the full address."
          required
        />
        <div className="field">
          <label htmlFor="slug">Custom back-half (optional)</label>
          <div className="slug-input">
            <span className="slug-prefix">{prefix.replace(/^https?:\/\//, "")}</span>
            <input
              id="slug"
              name="slug"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="spring-sale"
              autoComplete="off"
              aria-describedby="slug-hint"
            />
          </div>
          <p id="slug-hint" className="muted small">
            3 to 30 characters: letters, numbers, hyphens or underscores.
          </p>
        </div>
        {atLimit && (
          <Alert kind="info">
            You have used all links for this month on the Free plan.{" "}
            <Link href="/dashboard/billing">Upgrade to Pro</Link> for unlimited links.
          </Alert>
        )}
        <button type="submit" className="btn btn-primary" disabled={busy || disabled || atLimit}>
          {busy ? "Creating…" : "Create short link"}
        </button>
        {disabled && <p className="muted small">Confirm your email to enable this.</p>}
      </form>
    </section>
  );
}

function UsageCard({ plan, usage }: { plan: string; usage: Usage | null }) {
  const used = usage?.used ?? 0;
  const limit = usage?.limit ?? null;
  const pct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  return (
    <section className="card" aria-labelledby="usage-heading">
      <h2 id="usage-heading" className="card-title">
        {plan} plan
      </h2>
      {limit === null ? (
        <p className="usage-count">
          <strong>{used}</strong> links created this month.{" "}
          <span className="muted">Unlimited on this plan.</span>
        </p>
      ) : (
        <>
          <p className="usage-count">
            <strong>{used}</strong> of {limit} links used this month
          </p>
          <div
            className="meter"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={limit}
            aria-valuenow={used}
            aria-label="Links used this month"
          >
            <span style={{ width: `${pct}%` }} />
          </div>
        </>
      )}
      <p className="muted small">
        {plan === "Free" ? (
          <>
            Your limit resets on the 1st of each month.{" "}
            <Link href="/dashboard/billing">See Pro plans</Link>
          </>
        ) : (
          "Pro includes unlimited links and one year of click history."
        )}
      </p>
    </section>
  );
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }
  return (
    <button
      type="button"
      className="btn btn-ghost btn-sm"
      onClick={copy}
      aria-label={`Copy ${text}`}
    >
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

function LinkList({ links }: { links: PublicLink[] }) {
  if (links.length === 0) {
    return (
      <section className="card empty" aria-labelledby="links-heading">
        <h2 id="links-heading" className="card-title">
          No links yet
        </h2>
        <p className="muted">Shorten your first link above. It will show up here.</p>
      </section>
    );
  }
  return (
    <section aria-labelledby="links-heading" className="links-section">
      <h2 id="links-heading" className="card-title">
        Your links
      </h2>
      <ul className="link-list">
        {links.map((link) => (
          <li key={link.id} className="link-item">
            <div className="link-main">
              <a
                href={link.shortUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="link-short"
              >
                {link.shortUrl.replace(/^https?:\/\//, "")}
              </a>
              <div className="link-target" title={link.targetUrl}>
                {link.targetUrl}
              </div>
              <div className="muted small">
                Created {new Date(link.createdAt).toLocaleDateString()} · {link.status}
              </div>
            </div>
            <div className="link-actions">
              <span className="clicks-count">
                <strong>{link.clicks}</strong> {link.clicks === 1 ? "click" : "clicks"}
              </span>
              <Link href={`/dashboard/links/${link.id}`} className="btn btn-ghost btn-sm">
                Analytics
              </Link>
              <CopyButton text={link.shortUrl} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
