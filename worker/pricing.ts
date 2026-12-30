import { Address, scValToNative, TransactionBuilder, Networks, xdr } from "@stellar/stellar-sdk";
import { CONTRACT_ID } from "../src/config.ts";
import type { D1Like, D1KV } from "./d1kv.ts";
import { KATHO, KATHO_SLUG, LIMITS, type Artist } from "../src/artist.ts";
import { currentUsdc, toUsdc, validRate, type ExchangeRate, type Priced, type SavedPrice, type PriceCurrency } from "../src/currency.ts";

export interface PricingEnv { DB: D1Like; KV: D1KV; STORAGE_ENV?: string; }

const TTL = 600_000;
const FALLBACK_TTL = 60_000;
export const QUOTE_TTL = 15 * 60_000;

type Entry = { value: ExchangeRate; until: number };
const memory = new WeakMap<object, Entry>();

function edgeCache(): Cache | null {
  try { return ((globalThis as any).caches?.default as Cache) || null; } catch { return null; }
}
const cacheKey = (env: PricingEnv) => new Request("https://cename.com.ar/api/rate?cache=" + encodeURIComponent(env.STORAGE_ENV || "prod"));

async function getJson(url: string): Promise<any> {
  const r = await fetch(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(4000) });
  if (!r.ok) throw new Error("rate " + r.status);
  return r.json();
}

function criptoyaRate(d: any): number | null {
  if (!d || typeof d !== "object") return null;
  if (validRate(d.binance?.ask)) return d.binance.ask;
  const values = Object.values(d).map((x: any) => x?.ask).filter(validRate).sort((a, b) => a - b);
  if (!values.length) return null;
  const m = Math.floor(values.length / 2);
  return values.length % 2 ? values[m] : (values[m - 1] + values[m]) / 2;
}

async function saveCache(env: PricingEnv, value: ExchangeRate, ttl: number) {
  memory.set(env.DB, { value, until: Date.now() + ttl });
  const c = edgeCache();
  if (c) {
    try {
      await c.put(cacheKey(env), new Response(JSON.stringify({ value, until: Date.now() + ttl }), {
        headers: { "content-type": "application/json", "cache-control": "public, max-age=" + Math.floor(ttl / 1000) },
      }));
    } catch {}
  }
}

export async function getRate(env: PricingEnv): Promise<ExchangeRate | null> {
  const now = Date.now();
  const c = edgeCache();
  if (c) {
    try {
      const hit = await c.match(cacheKey(env));
      if (hit) {
        const e = (await hit.json()) as Entry;
        if (e && validRate(e.value?.rate) && e.until > now) {
          memory.set(env.DB, e);
          return e.value;
        }
      }
    } catch {}
  }

  const mem = env.DB ? memory.get(env.DB) : undefined;
  if (!c && mem && mem.until > now) return mem.value;

  let fresh: ExchangeRate | null = null;
  try {
    const d = await getJson("https://dolarapi.com/v1/dolares/cripto");
    if (validRate(d?.venta)) fresh = { rate: d.venta, source: "dolarapi", updatedAt: typeof d.fechaActualizacion === "string" ? d.fechaActualizacion : new Date(now).toISOString(), fetchedAt: Date.now() };
  } catch {}
  if (!fresh) {
    try {
      const d = await getJson("https://criptoya.com/api/usdc/ars");
      const r = criptoyaRate(d);
      if (validRate(r)) fresh = { rate: r, source: "criptoya", updatedAt: new Date().toISOString(), fetchedAt: Date.now() };
    } catch {}
  }
  if (fresh) {
    try {
      await env.DB.prepare(
        "INSERT INTO exchange_rates (pair, rate, source, updated_at, fetched_at) VALUES ('USDC/ARS', ?, ?, ?, ?) ON CONFLICT(pair) DO UPDATE SET rate = excluded.rate, source = excluded.source, updated_at = excluded.updated_at, fetched_at = excluded.fetched_at",
      ).bind(fresh.rate, fresh.source, fresh.updatedAt, fresh.fetchedAt).run();
    } catch {}
    await saveCache(env, fresh, TTL);
    return fresh;
  }

  let saved: ExchangeRate | null = mem?.value ? { ...mem.value, source: "saved" } : null;
  try {
    const row = await env.DB.prepare("SELECT rate, source, updated_at, fetched_at FROM exchange_rates WHERE pair = 'USDC/ARS' LIMIT 1").bind().first<any>();
    if (row && validRate(row.rate)) saved = { rate: row.rate, source: "saved", updatedAt: row.updated_at, fetchedAt: row.fetched_at };
  } catch {}
  if (saved) await saveCache(env, saved, FALLBACK_TTL);
  return saved;
}

export class PriceError extends Error {
  readonly code: "bad_price" | "bad_request" | "not_found" | "rate_unavailable";
  constructor(code: PriceError["code"], detail?: string) {
    super(detail || code);
    this.code = code;
  }
}

export async function normalizeProfilePrices(env: PricingEnv, p: Artist): Promise<void> {
  if (!p || !Array.isArray(p.types)) return;
  let rate: ExchangeRate | null | undefined;
  for (let i = 0; i < p.types.length; i++) {
    const t = p.types[i];
    if (!t || typeof t !== "object") continue;
    if (t.priceCurrency !== undefined && t.priceCurrency !== "USDC" && t.priceCurrency !== "ARS") throw new PriceError("bad_request", "types." + i + ".priceCurrency");
    if (t.priceCurrency === "ARS") {
      if (typeof t.priceArs !== "number" || !Number.isFinite(t.priceArs) || t.priceArs <= 0) throw new PriceError("bad_price", "types." + i + ".priceUsdc");
      if (rate === undefined) rate = await getRate(env);
      if (!rate) throw new PriceError("rate_unavailable");
      t.priceArs = Math.round(t.priceArs);
      t.priceUsdc = toUsdc(t.priceArs, rate.rate);
    } else {
      t.priceCurrency = "USDC";
      delete t.priceArs;
    }
  }
}

export async function saveOfferPrices(env: PricingEnv, p: Artist): Promise<void> {
  const now = Date.now();
  const types = (p.types || []).map((t) => ({
    id: t.id, currency: t.priceCurrency === "ARS" ? "ARS" : "USDC",
    ars: t.priceCurrency === "ARS" ? t.priceArs ?? null : null, usdc: t.priceUsdc,
  }));
  await env.DB.prepare(
    "INSERT INTO offer_prices (slug, type_id, currency, price_ars, price_usdc, updated_at) SELECT ?, json_extract(value, '$.id'), json_extract(value, '$.currency'), json_extract(value, '$.ars'), json_extract(value, '$.usdc'), ? FROM json_each(?) WHERE true ON CONFLICT(slug, type_id) DO UPDATE SET currency = excluded.currency, price_ars = excluded.price_ars, price_usdc = excluded.price_usdc, updated_at = excluded.updated_at",
  ).bind(p.slug, now, JSON.stringify(types)).run();
}

type OfferRow = { type_id: string; currency: PriceCurrency; price_ars: number | null; price_usdc: number };

export async function loadPricingProfile(env: PricingEnv, slug: string): Promise<Artist | null> {
  const p = ((await env.KV.get("profile:" + slug, "json")) as Artist | null) || (slug === KATHO_SLUG ? structuredClone(KATHO) : null);
  if (!p) return null;
  const { results } = await env.DB.prepare("SELECT type_id, currency, price_ars, price_usdc FROM offer_prices WHERE slug = ?").bind(slug).all<OfferRow>();
  if (!results?.length) return p;
  const rows = new Map(results.map((r) => [r.type_id, r]));
  return {
    ...p,
    types: p.types.map((t) => {
      const r = rows.get(t.id);
      if (!r) return t;
      const { priceArs: _old, ...rest } = t;
      return r.currency === "ARS" ? { ...rest, priceCurrency: "ARS" as const, priceArs: Number(r.price_ars), priceUsdc: r.price_usdc } : { ...rest, priceCurrency: "USDC" as const, priceUsdc: r.price_usdc };
    }),
  };
}

async function slugOf(env: PricingEnv, artist: string): Promise<string | null> {
  if (artist === KATHO.address && !(await env.KV.get("profile:" + KATHO_SLUG))) return KATHO_SLUG;
  return env.KV.get("addr:" + artist);
}

export type QuoteRow = {
  id: string; commission_id: number | null; collector: string; artist: string; slug: string; type_id: string;
  currency: PriceCurrency; price_ars: number | null; total: string; royalty_bps: number;
  exchange_rate: number | null; rate_source: string | null; created_at: number;
};

export const unitsOf = (usdc: number) => BigInt(Math.round(usdc * 1e7));

export function savedPrice(q: QuoteRow): SavedPrice {
  return {
    currency: q.currency, priceArs: q.price_ars, priceUsdc: Number(q.total) / 1e7,
    exchangeRate: q.exchange_rate, rateSource: q.rate_source, at: q.created_at,
  };
}

export async function makeQuote(env: PricingEnv, b: Record<string, unknown>): Promise<QuoteRow> {
  const { slug, typeId, artist, collector } = b;
  if (typeof artist !== "string" || !artist || typeof collector !== "string" || !collector || typeof typeId !== "string" || !typeId || typeId.length > 24) throw new PriceError("bad_request");
  const owner = await slugOf(env, artist);
  // The local demo uses a throwaway artist address for Katho's profile.
  const resolved = owner || (slug === KATHO_SLUG ? KATHO_SLUG : null);
  if (!resolved) throw new PriceError("not_found");
  if (slug !== undefined && slug !== resolved) throw new PriceError("bad_request");
  const p = await loadPricingProfile(env, resolved);
  const t = p?.types.find((x) => x.id === typeId);
  if (!t) throw new PriceError("not_found");
  const rate = await getRate(env);
  const currency: PriceCurrency = t.priceCurrency === "ARS" ? "ARS" : "USDC";
  if (currency === "ARS" && !rate) throw new PriceError("rate_unavailable");
  const amount = currency === "ARS" ? currentUsdc(t, rate!.rate) : t.priceUsdc;
  if (!(Number.isFinite(amount) && amount > 0) || (LIMITS.priceMax !== null && amount > LIMITS.priceMax)) throw new PriceError("bad_price");
  const q: QuoteRow = {
    id: crypto.randomUUID(), commission_id: null, collector, artist, slug: resolved, type_id: typeId,
    currency, price_ars: currency === "ARS" ? Number(t.priceArs) : null,
    total: unitsOf(amount).toString(), royalty_bps: Math.round(t.royaltyPct * 100),
    exchange_rate: rate?.rate ?? null, rate_source: rate?.source ?? null, created_at: Date.now(),
  };
  return q;
}

export async function insertQuote(env: PricingEnv, q: QuoteRow): Promise<void> {
  await env.DB.prepare(
    "INSERT INTO commission_prices (id, commission_id, collector, artist, slug, type_id, currency, price_ars, total, royalty_bps, exchange_rate, rate_source, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
  ).bind(q.id, q.commission_id, q.collector, q.artist, q.slug, q.type_id, q.currency, q.price_ars, q.total, q.royalty_bps, q.exchange_rate, q.rate_source, q.created_at).run();
}

export async function getQuote(env: PricingEnv, id: unknown): Promise<QuoteRow | null> {
  if (typeof id !== "string" || !/^[a-f0-9-]{36}$/.test(id)) return null;
  return env.DB.prepare("SELECT * FROM commission_prices WHERE id = ?").bind(id).first<QuoteRow>();
}

export async function attachQuote(env: PricingEnv, id: unknown, commissionId: number, c: { collector: string; artist: string; total?: number }): Promise<QuoteRow | null> {
  const q = await getQuote(env, id);
  if (!q || q.collector !== c.collector || q.artist !== c.artist || c.total === undefined || unitsOf(c.total) !== BigInt(q.total)) return null;
  if (q.commission_id !== null) return q.commission_id === commissionId ? q : null;
  await env.DB.prepare("UPDATE commission_prices SET commission_id = ? WHERE id = ? AND commission_id IS NULL AND NOT EXISTS (SELECT 1 FROM commission_prices WHERE commission_id = ?)").bind(commissionId, q.id, commissionId).run();
  return getQuote(env, q.id);
}

export async function commissionPrice(env: PricingEnv, commissionId: number): Promise<SavedPrice | null> {
  const q = await env.DB.prepare("SELECT * FROM commission_prices WHERE commission_id = ?").bind(commissionId).first<QuoteRow>();
  return q ? savedPrice(q) : null;
}

export async function currentPriceMatches(env: PricingEnv, artist: string, total: bigint, royaltyBps: number, collector?: string): Promise<boolean> {
  const slug = await slugOf(env, artist);
  if (!slug && !collector) return true;
  if (collector) {
    const { results } = await env.DB.prepare(
      "SELECT total, royalty_bps FROM commission_prices WHERE collector = ? AND artist = ? AND created_at >= ? AND commission_id IS NULL",
    ).bind(collector, artist, Date.now() - QUOTE_TTL).all<{ total: string; royalty_bps: number }>();
    if (results?.some((q) => BigInt(q.total) === total && q.royalty_bps === royaltyBps)) return true;
  }
  if (!slug) return true;
  const p = await loadPricingProfile(env, slug);
  if (!p) return true;
  let rate: ExchangeRate | null | undefined;
  for (const t of p.types) {
    if (Math.round(t.royaltyPct * 100) !== royaltyBps) continue;
    if (t.priceCurrency === "ARS" && rate === undefined) rate = await getRate(env);
    if (t.priceCurrency === "ARS" && !rate) continue;
    const amount = currentUsdc(t as Priced, rate?.rate);
    if (t.priceCurrency === "ARS" && LIMITS.priceMax !== null && amount > LIMITS.priceMax) continue;
    if (unitsOf(amount) === total) return true;
  }
  return false;
}

export async function legacyPrice(env: PricingEnv, artist: string, total: bigint, royaltyBps: number): Promise<SavedPrice | null> {
  const slug = await slugOf(env, artist);
  const p = slug ? await loadPricingProfile(env, slug) : null;
  const rate = await getRate(env);
  const t = p?.types.find((x) => Math.round(x.royaltyPct * 100) === royaltyBps &&
    (x.priceCurrency !== "ARS" || !!rate) && unitsOf(currentUsdc(x, rate?.rate)) === total);
  return {
    currency: t?.priceCurrency === "ARS" ? "ARS" : "USDC",
    priceArs: t?.priceCurrency === "ARS" ? Number(t.priceArs) : null,
    priceUsdc: Number(total) / 1e7,
    exchangeRate: rate?.rate ?? null, rateSource: rate?.source ?? null, at: Date.now(),
  };
}

const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), {
  status, headers: { "content-type": "application/json", "cache-control": "no-store" },
});

export async function rateApi(req: Request, env: PricingEnv): Promise<Response> {
  if (req.method !== "GET" && req.method !== "HEAD") return json({ error: "method" }, 405);
  const r = await getRate(env);
  if (!r) return json({ error: "rate_unavailable" }, 503);
  const body = JSON.stringify({ pair: "USDC/ARS", rate: r.rate, source: r.source, updatedAt: r.updatedAt });
  return new Response(req.method === "HEAD" ? null : body, {
    headers: { "content-type": "application/json", "cache-control": "no-store", "access-control-allow-origin": "*" },
  });
}

export function priceError(e: unknown): Response | null {
  if (!(e instanceof PriceError)) return null;
  return json({ error: e.code, ...(e.message.startsWith("types.") ? { field: e.message, rule: e.code === "bad_price" ? "range" : "format" } : {}) }, e.code === "rate_unavailable" ? 503 : e.code === "not_found" ? 404 : 400);
}

type CreateCall = { collector: string; artist: string; total: bigint; royaltyBps: number };
const unwrap = (x: any) => (typeof x === "function" ? x() : x);

function textOf(x: any): string {
  x = unwrap(x);
  if (typeof x === "string") return x;
  if (x?.bytes) return Buffer.from(x.bytes).toString();
  return String(x);
}
function addressOf(x: any): string {
  x = unwrap(x);
  try { return Address.fromScAddress(x).toString(); } catch {}
  try { return String(scValToNative(x)); } catch {}
  return "";
}

function callsFrom(f0: any): CreateCall[] {
  const f = unwrap(f0);
  if (!f) return [];
  const cid = addressOf(unwrap(f.contractAddress) ?? null);
  const fn = textOf(unwrap(f.functionName));
  const raw = (unwrap(f.args) || []) as any[];
  if (cid === CONTRACT_ID && fn === "create") {
    const a = raw.map((x) => scValToNative(x));
    return [{ collector: String(a[0]), artist: String(a[1]), total: BigInt(a[5]), royaltyBps: Number(a[7]) }];
  }
  if (fn === "execute" && raw.length >= 3) {
    const target = scValToNative(raw[0]);
    const method = scValToNative(raw[1]);
    const args = scValToNative(raw[2]);
    if (String(target) === CONTRACT_ID && String(method) === "create" && Array.isArray(args)) {
      return [{ collector: String(args[0]), artist: String(args[1]), total: BigInt(args[5]), royaltyBps: Number(args[7]) }];
    }
  }
  return [];
}

async function rejectCalls(env: PricingEnv, calls: CreateCall[]): Promise<boolean> {
  for (const c of calls) {
    if (!(await currentPriceMatches(env, c.artist, c.total, c.royaltyBps, c.collector))) return true;
  }
  return false;
}

export async function badSponsoredCreate(env: PricingEnv, tx: { operations: readonly any[] }): Promise<boolean> {
  const calls: CreateCall[] = [];
  for (const o of tx.operations) {
    if (o.type !== "invokeHostFunction") continue;
    const f = typeof o.func?.invokeContract === "function" ? o.func.invokeContract() : o.func?.invokeContract;
    calls.push(...callsFrom(f));
  }
  return rejectCalls(env, calls);
}

export async function badPasskeyCreate(env: PricingEnv, func: string): Promise<boolean> {
  let calls: CreateCall[] = [];
  try {
    const h: any = xdr.HostFunction.fromXDR(func, "base64");
    const f = typeof h.invokeContract === "function" ? h.invokeContract() : h.invokeContract;
    calls = callsFrom(f);
  } catch {
    return false;
  }
  return rejectCalls(env, calls);
}
