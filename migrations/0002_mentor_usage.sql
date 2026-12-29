CREATE TABLE IF NOT EXISTS mentor_usage (
  subject TEXT NOT NULL,
  called_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS mentor_usage_time ON mentor_usage(called_at);
