CREATE TABLE IF NOT EXISTS kv (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  expires_at INTEGER NULL,
  metadata TEXT NULL
);
CREATE INDEX IF NOT EXISTS kv_prefix ON kv (key);
CREATE INDEX IF NOT EXISTS kv_expires ON kv (expires_at);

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

CREATE TABLE IF NOT EXISTS contact_emails (
  address TEXT PRIMARY KEY,
  email TEXT NOT NULL DEFAULT '',
  email_on INTEGER NOT NULL DEFAULT 1,
  lang TEXT NOT NULL DEFAULT 'es',
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS mail_log (
  key TEXT PRIMARY KEY,
  status TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS offer_prices (
  slug TEXT NOT NULL,
  type_id TEXT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USDC' CHECK (currency IN ('USDC', 'ARS')),
  price_ars INTEGER NULL,
  price_usdc REAL NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (slug, type_id)
);

CREATE TABLE IF NOT EXISTS commission_prices (
  id TEXT PRIMARY KEY,
  commission_id INTEGER NULL UNIQUE,
  collector TEXT NOT NULL,
  artist TEXT NOT NULL,
  slug TEXT NOT NULL,
  type_id TEXT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USDC' CHECK (currency IN ('USDC', 'ARS')),
  price_ars INTEGER NULL,
  total TEXT NOT NULL,
  royalty_bps INTEGER NOT NULL,
  exchange_rate REAL NULL,
  rate_source TEXT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS commission_prices_parties ON commission_prices (collector, artist, created_at);

CREATE TABLE IF NOT EXISTS exchange_rates (
  pair TEXT PRIMARY KEY,
  rate REAL NOT NULL,
  source TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  fetched_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS demo_data (
  key TEXT PRIMARY KEY,
  is_demo INTEGER NOT NULL DEFAULT 1 CHECK (is_demo IN (0, 1))
);
