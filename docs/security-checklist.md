# Security checklist

Status as of Phase 6. Items marked **Before launch** must be done before real users sign up.

## In place

### Accounts and sessions

- Passwords are hashed with scrypt (salted, per-password). Minimum length is 10 characters.
- Session tokens are 32 random bytes. Only a SHA-256 hash is stored in the database.
- The session cookie is `httpOnly`, `SameSite=Lax`, and `Secure` in production. Sessions last 30 days.
- Logout deletes the session. A password reset deletes every session for that account.
- Suspended accounts are rejected on every request, not only at login.
- Login errors are generic ("Email or password is incorrect"), so they do not reveal which accounts exist.
- Forgot-password always answers 202, so it does not reveal which emails have accounts.
- Verification and reset tokens are single-use, stored as hashes, and expire (24 hours and 1 hour).

### Abuse controls

- Rate limits, per IP address, stored in Redis (fixed window):

  | Route                            | Limit             |
  | -------------------------------- | ----------------- |
  | `POST /auth/signup`              | 10 per hour       |
  | `POST /auth/login`               | 20 per 15 minutes |
  | `POST /auth/forgot-password`     | 5 per hour        |
  | `POST /auth/reset-password`      | 10 per hour       |
  | `POST /auth/resend-verification` | 5 per hour        |
  | `POST /links`                    | 60 per 10 minutes |
  | `POST /billing/checkout`         | 20 per hour       |
  | `POST /reports`                  | 10 per hour       |

- Blocked requests get `429` with `Retry-After`. If Redis is down, limits are skipped and a warning is logged, so sign-in keeps working.
- Plan limits (25 links a month on Free) are enforced on the server.
- Admins can disable or flag any link. Disabled links stop redirecting at once, because the cache is cleared.
- Anyone can report a short link. Reports go to the admin queue.

### Input and data handling

- Every request body is validated with zod before use. Invalid input returns `400` with a plain message.
- All SQL uses parameter binding. LIKE searches escape `%` and `_`.
- Target URLs must be `http` or `https`. Other schemes (such as `javascript:`) are rejected.
- Click data stores country (from `cf-ipcountry` only), device type and referrer host. IP addresses are not stored.
- Reserved back-halves (such as `admin` and `api`) cannot be used for short links.

### HTTP hardening

- API: Helmet is enabled, which sets `X-Content-Type-Options`, `X-Frame-Options` and other headers. `X-Powered-By` is removed.
- Web: `Content-Security-Policy` (no third-party origins, `frame-ancestors 'none'`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, a restricted `Permissions-Policy`, and `Strict-Transport-Security` in production.
- `TRUST_PROXY` controls how many reverse proxies sit in front of the API, so rate limits see the real client IP.
- Error pages (404 and 500) show no stack traces or internal details.

### Admin and audit

- Admin routes check the role on the server (`AdminGuard`). The web admin area is a convenience only.
- Every admin change (suspend, restore, link status, report resolution) is written to `audit_logs` with the actor.

### Payments

- Stripe webhooks are verified against the raw request body. Invalid signatures get `400`.
- Each Stripe event is applied once (event IDs are stored).
- No card data touches this server. Checkout and the billing portal are hosted by Stripe.

### Dependencies and secrets

- `pnpm audit --prod` reported no known vulnerabilities (run during Phase 6).
- `.env` and `.env.*` are git-ignored. `.env.example` contains placeholders only.

### Tests

- API tests cover auth, plan limits, billing webhooks, admin access control, link moderation, report flow, rate limits, headers and the trust-proxy setting.
- Worker tests cover click parsing, storage, and recovery of unacknowledged events.
- Playwright tests cover the public site, sign-in, link creation and redirect, admin access, and reporting.

## Known gaps and decisions

- **CSP uses `'unsafe-inline'`** for scripts and styles, because Next.js needs inline code to hydrate. Nonce-based CSP would remove this and is a later improvement.
- **Redirects are not rate-limited.** The redirect path is the hot path and has no limiter. Abuse at that volume should be handled at the edge (Cloudflare or the Traefik proxy).
- **No CAPTCHA** on signup or reports. Add one if signup or report abuse appears.
- **No CSRF tokens.** The session cookie is `SameSite=Lax` and every write endpoint accepts JSON only, so a cross-site form cannot submit a JSON body. Revisit if non-JSON endpoints are added.
- **No malware or phishing scanning.** Protection relies on user reports and admin review. A safe-browsing lookup can be added later.
- **Rate limits are per IP.** Shared networks (offices, mobile carriers) can hit limits together. Tune the numbers from real traffic.

## Before launch

- [ ] **Real email delivery.** The `console` provider writes verification and reset links to the API log. Those links are live credentials, so never ship with console email. Add SMTP or Resend.
- [ ] **Strong secrets.** Replace every `change_me` value in `.env` on the server. Generate database passwords and any other secrets with a password manager or `openssl rand -base64 32`.
- [ ] **Set `TRUST_PROXY=1`** behind Coolify so rate limits see client IPs. Check that a request from one client does not affect another client's limit.
- [ ] **Set `NODE_ENV=production`** so cookies are `Secure` and HSTS is sent.
- [ ] **Stripe live keys** only after the test-mode flow is verified end to end. Register the production webhook URL and set `STRIPE_WEBHOOK_SECRET` from that endpoint.
- [ ] **Privacy policy and terms.** The site has placeholder text. A real policy and terms must be published, and account deletion and data export must exist before launch (not yet built).
- [ ] **Backups.** Schedule PostgreSQL backups and test a restore.
- [ ] **Monitoring.** Health checks, error alerts and uptime monitoring on the API and web app.
- [ ] **Edge protection.** Configure rate limiting or bot protection at the proxy for the redirect path.
- [ ] **Review the CSP** against the production build in a browser console (no violations).
- [ ] **Re-run `pnpm audit --prod`** and the full test suite on the release commit.
