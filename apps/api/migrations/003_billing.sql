-- Phase 4: Pro plan, Stripe customer link, subscription state, and webhook idempotency.

ALTER TABLE plans ALTER COLUMN monthly_link_limit DROP NOT NULL;
ALTER TABLE plans ADD COLUMN history_days integer NOT NULL DEFAULT 7;
UPDATE plans SET history_days = 7 WHERE id = 'free';

INSERT INTO plans (id, name, monthly_link_limit, history_days) VALUES ('pro', 'Pro', NULL, 365);

ALTER TABLE users ADD COLUMN stripe_customer_id text UNIQUE;

CREATE TABLE subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  stripe_subscription_id text NOT NULL UNIQUE,
  stripe_price_id text NOT NULL,
  billing_interval text NOT NULL CHECK (billing_interval IN ('month', 'year')),
  status text NOT NULL,
  current_period_end timestamptz,
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX subscriptions_user_idx ON subscriptions (user_id, updated_at DESC);

-- Every webhook event id we have processed. A repeated id is ignored.
CREATE TABLE stripe_events (
  id text PRIMARY KEY,
  type text NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now()
);
