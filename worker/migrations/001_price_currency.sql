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
