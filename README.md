# Atlinky

Atlinky is a URL shortener with short links, QR codes, click analytics, Free and Pro plans, and an admin console. It is built as a pnpm monorepo.

| Part                        | Path                       | Stack                                |
| --------------------------- | -------------------------- | ------------------------------------ |
| Website and dashboards      | `apps/web`                 | Next.js 16 (App Router), React 19    |
| API                         | `apps/api`                 | NestJS 11, PostgreSQL, Redis, Stripe |
| Click worker                | `apps/worker`              | Node.js, Redis streams               |
| End-to-end tests            | `apps/e2e`                 | Playwright                           |
| Shared types and validation | `packages/shared`          | zod                                  |
| Local infrastructure        | `infra/docker-compose.yml` | PostgreSQL 16, Redis 7               |

## Requirements

- Node.js 22 or newer (tested on Node 24)
- pnpm 10 or newer
- Docker (for PostgreSQL and Redis)
- Google Chrome (only for the Playwright suite)

## First-time setup

```bash
pnpm install
cp .env.example .env          # then edit the values, see "Configuration"
pnpm infra:up                 # starts PostgreSQL and Redis in Docker
pnpm --filter @atlinky/api db:migrate
```

## Running locally

Build and start each service in its own terminal:

```bash
pnpm --filter @atlinky/shared build
pnpm --filter @atlinky/api build && node --env-file=.env apps/api/dist/main.js
pnpm --filter @atlinky/web build && pnpm --filter @atlinky/web start
pnpm --filter @atlinky/worker build && node --env-file=.env apps/worker/dist/index.js
```

Open http://localhost:3000. The API listens on http://localhost:4000 and the web app proxies `/api/*` and `/r/*` to it.

## Configuration

All settings live in `.env` at the repository root. Never commit this file. `.env.example` lists every key.

| Key                                                                                                 | Purpose                                                                                                  |
| --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                                                                      | PostgreSQL connection string                                                                             |
| `REDIS_URL`                                                                                         | Redis connection string (redirect cache, rate limits, click stream)                                      |
| `APP_URL`                                                                                           | Public web address, used in emails and Stripe redirects                                                  |
| `API_URL`                                                                                           | API address for server-side use                                                                          |
| `SHORT_LINK_BASE`                                                                                   | Prefix shown for short links, for example `https://atlinky.example/r`                                    |
| `TRUST_PROXY`                                                                                       | Number of reverse proxies in front of the API. Set to `1` behind Coolify. Leave unset for direct access. |
| `EMAIL_PROVIDER`                                                                                    | `console` prints emails to the API log. SMTP or Resend is added before launch.                           |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_PRO_MONTHLY`, `STRIPE_PRICE_PRO_YEARLY` | Stripe test-mode billing. Leave empty to disable billing.                                                |

## Tests

```bash
pnpm typecheck     # all packages
pnpm lint          # ESLint
pnpm format:check  # Prettier
pnpm test          # API (Vitest + Supertest) and worker (Vitest)
```

The API and worker tests use separate databases (`atlinky_test`, `atlinky_worker_test`) and Redis databases 1 and 2. They never touch the development data.

End-to-end tests run against the built API and web app on localhost, using the development database. Each run creates its own accounts and removes them afterwards:

```bash
pnpm --filter @atlinky/api build
pnpm --filter @atlinky/web build
pnpm --filter @atlinky/e2e e2e
```

## Project structure

```
apps/
  web/      Next.js: marketing site (app/(marketing)), auth pages, dashboard, admin
  api/      NestJS: auth, links, redirects, analytics, billing, admin, migrations/
  worker/   Consumes click events from Redis and writes them to PostgreSQL
  e2e/      Playwright tests
packages/
  shared/   Validation schemas, plan definitions, shared constants
infra/      Docker Compose for local PostgreSQL and Redis
scripts/    Health check, redirect benchmark, Stripe webhook simulator
```

## Useful scripts

- `node scripts/health-check.mjs`: checks that the Docker services are healthy.
- `node scripts/bench-redirect.mjs <url> [requests] [concurrency]`: measures redirect latency.
- `STRIPE_WEBHOOK_SECRET=... node scripts/stripe-webhook-sim.mjs <customerId> <status> [month|year] [true|false]`: sends a correctly signed subscription event to the local API, for testing plan changes without Stripe.

## Documentation

- [Security checklist](docs/security-checklist.md): what is in place, and what must be done before launch.
- [Project plan](project-plan.html): phases, scope and acceptance criteria.
