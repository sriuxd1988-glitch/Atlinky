-- Phase 3: one row per redirect, written by the worker from the Redis click stream.

CREATE TABLE clicks (
  id bigserial PRIMARY KEY,
  link_id uuid NOT NULL REFERENCES links (id) ON DELETE CASCADE,
  occurred_at timestamptz NOT NULL,
  country text NOT NULL DEFAULT 'unknown',
  device text NOT NULL DEFAULT 'unknown',
  referrer text NOT NULL DEFAULT 'direct'
);

CREATE INDEX clicks_link_time_idx ON clicks (link_id, occurred_at);
