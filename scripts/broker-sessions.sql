-- Apply only to a dedicated broker session database after operator approval.
CREATE TABLE IF NOT EXISTS broker_sessions (
  handle_hash TEXT PRIMARY KEY,
  ciphertext TEXT NOT NULL,
  expires INTEGER NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0,
  lock_until INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS broker_expiry ON broker_sessions(expires);
