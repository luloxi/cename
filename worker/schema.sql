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

-- Blog (additive). `slug`, `title`, `excerpt`, `cover`, `body` hold the published version. `draft` is the editors' working copy (JSON), so
-- editing a live article never changes it until "Publicar". slug stays NULL until the first publish and is unique from then on.
CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY,
  slug TEXT NULL,
  title TEXT NOT NULL DEFAULT '',
  excerpt TEXT NOT NULL DEFAULT '',
  cover TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft',
  draft TEXT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  published_at INTEGER NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS posts_slug ON posts (slug) WHERE slug IS NOT NULL;
CREATE INDEX IF NOT EXISTS posts_status_pub ON posts (status, published_at);
