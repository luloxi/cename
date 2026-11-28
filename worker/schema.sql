-- D1 stand-in for the Workers KV namespace. One row per key.
CREATE TABLE IF NOT EXISTS kv (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  expires_at INTEGER NULL,
  metadata TEXT NULL
);
-- Prefix list (key >= prefix AND key < prefixEnd) uses this index; PRIMARY KEY already covers it.
CREATE INDEX IF NOT EXISTS kv_prefix ON kv (key);
CREATE INDEX IF NOT EXISTS kv_expires ON kv (expires_at);
