-- Floe cloud journal on Cloudflare D1.
-- One row per item a person keeps: trades and every other record (accounts, payouts, plans,
-- day notes, habits, logos, settings), each as JSON in the shape the app already uses.
-- Every query filters by user_id, which the server takes from the person's verified Google sign-in.
CREATE TABLE IF NOT EXISTS items (
  user_id    TEXT    NOT NULL,          -- "g:" + Google account id
  id         TEXT    NOT NULL,          -- the app's own id for the trade or record
  kind       TEXT    NOT NULL,          -- "trade", "account", "txn", "plan", ...
  data       TEXT    NOT NULL,          -- JSON
  updated_at INTEGER NOT NULL,          -- ms since 1970, set by the server
  deleted    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, id)
);
CREATE INDEX IF NOT EXISTS items_user_updated ON items (user_id, updated_at);
