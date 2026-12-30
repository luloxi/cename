import { Account, Contract, Networks, TransactionBuilder, nativeToScVal, scValToNative, xdr } from "@stellar/stellar-sdk";
import { CONTRACT_ID, EXPERT, RPC_URL, txLink } from "../src/config.ts";
import { KATHO, KATHO_SLUG, SLUG_RE, kindsOf, type Artist } from "../src/artist.ts";
import { isDemoProfile, PUBLIC_PROFILE_FILTER, publicProfiles } from "./demo.ts";
import { KINDS, fold } from "../src/kinds.ts";
import { applyFilters, buildCatalog, type MarketCard } from "../src/market.ts";
import { PLATFORM_FEE_PCT, PROTOCOL_FEE_PCT, TW_ID_BASE, splitQuarters, type TwRecord } from "../src/escrow/mapping.ts";
import { DICTS } from "../src/i18n.ts";
import { contractRules } from "../src/terms.ts";
import type { D1KV, D1Like } from "./d1kv.ts";
import { getRate } from "./pricing.ts";
import { CURRENCY_TERMS, toArs, validRate, withRate, type ExchangeRate } from "../src/currency.ts";

export interface McpEnv {
  DB: D1Like;
  KV: D1KV;
  MEDIA?: R2Bucket;
  CERT_CONTRACT_ID?: string;
  STORAGE_ENV?: string;
}
export interface McpDeps {
  getProfile: (slug: string) => Promise<Artist | null>;
  slugByAddress: (address: string) => Promise<string | null>;
  exempt?: (req: Request) => Promise<boolean>;
}

const BASE = "https://cename.com.ar";
const READER = "GACCLHPYOUDSE762U3NU2XCPQE27EVNVVS7PQIOSZAUT75ZRJFNW7ZFA";
const MAX = 20;
const TTL = 120_000;
export const MCP_RATE_LIMIT = 60;
const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const ORDER_NOTE = "To commission a piece, open commission_url and sign on CENAME. This MCP is read-only: it never signs and never moves funds.";
const HASH = /^[a-f0-9]{64}$/i;

const t = DICTS.en;
const feeText = () => t.termsBody.find(([h]) => h === "Fee")![1];

export function howItWorks(lang: "es" | "en" = "en") {
  const d = DICTS[lang];
  return {
    steps: d.landSteps.map(([title, text]) => ({ title, text })),
    milestones: [
      { step: 1, name: "Budget", percent: 25, release: "When the artist accepts the budget" },
      { step: 2, name: "Sketches", percent: 25, release: "When the sketches are approved" },
      { step: 3, name: "JPG", percent: 25, release: "When the JPG is delivered" },
      { step: 4, name: "Finals", percent: 25, release: "When the finals are approved" },
    ],
    fee: {
      total_percent: PLATFORM_FEE_PCT + PROTOCOL_FEE_PCT,
      cename_percent: PLATFORM_FEE_PCT,
      trustless_work_percent: PROTOCOL_FEE_PCT,
      text: d.termsBody.find(([, p]) => /4[.,]3/.test(p) && p.includes("Trustless Work"))?.[1] || "",
    },
    disputes: {
      title: d.disputesTitle,
      description: d.disputesLede,
      rules: d.disputesBody.map(([title, text]) => ({ title, text })),
      url: BASE + "/legal#disputas",
    },
    terms: { url: BASE + "/legal#terminos", rules: d.termsBody.map(([title, text]) => ({ title, text })) },
    commission_note: ORDER_NOTE,
    network: "Stellar testnet",
  };
}

let llmsCache: string | null = null;
export function llmsText(): string {
  if (llmsCache) return llmsCache;
  const h = howItWorks("en");
  const sections = (items: readonly (readonly string[])[]) => items.map(([title, text]) => "### " + title + "\n\n" + text).join("\n\n");
  llmsCache = [
    "# CENAME",
    "",
    "> " + t.aboutBody[0],
    "",
    "CENAME is a marketplace for commissioned art. Payments use test USDC on Stellar testnet. No real money is used.",
    "",
    "## How a commission works",
    "",
    ...h.steps.map((s, i) => (i + 1) + ". **" + s.title + "**: " + s.text),
    "",
    "The payment is released in four milestones of 25% each:",
    "",
    ...h.milestones.map((m) => "- " + m.name + " (25%): " + m.release + "."),
    "",
    "## Fee",
    "",
    feeText(),
    "",
    "## Prices and currencies",
    "",
    "Artists set each offer's price in ARS (Argentine pesos) or USDC. " + CURRENCY_TERMS.en[1],
    "",
    "- Current exchange rate: " + BASE + "/api/rate",
    "- MCP search results include the original listing currency, the price in USDC and ARS, and the exchange rate.",
    "",
    "## Certificate of origin",
    "",
    t.landSteps[2][1],
    "",
    "When the finals are approved, CENAME mints the certificate on Stellar testnet. The certificate records the SHA-256 of the original work and, when available, the IPFS CID of its metadata. The original work and the metadata are stored on IPFS.",
    "",
    "",
    "## Links",
    "",
    "- [Explore commissions](" + BASE + "/explorar)",
    "- [Artists](" + BASE + "/artistas)",
    "- [Legal](" + BASE + "/legal)",
    "- [Source code](https://github.com/luloxi/cename)",
    "",
    "## MCP",
    "",
    "- Endpoint: " + BASE + "/mcp",
    "- Transport: Streamable HTTP. Send JSON-RPC 2.0 requests with POST and accept application/json.",
    "- Authentication: none. All tools are read-only and return only public data.",
    "- Tools: search_commissions, get_artist, verify_certificate, how_it_works.",
    "- " + ORDER_NOTE,
    "",
    "Client configuration:",
    "",
    "```json",
    JSON.stringify({ mcpServers: { cename: { url: BASE + "/mcp" } } }, null, 2),
    "```",
    "",
    "Example request:",
    "",
    "```sh",
    "curl -s " + BASE + "/mcp -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' -d '{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"tools/list\"}'",
    "```",
    "",
    "## " + t.termsTitle,
    "",
    BASE + "/legal#terminos",
    "",
    sections(t.termsBody),
    "",
    t.termsUpdated,
    "",
    "## Commission rules",
    "",
    contractRules("en"),
    "",
    "## " + t.disputesTitle,
    "",
    BASE + "/legal#disputas",
    "",
    t.disputesLede,
    "",
    sections(t.disputesBody),
    "",
    "## Tokenization",
    "",
    BASE + "/legal#tokenizacion",
    "",
  ].join("\n");
  return llmsCache;
}


export function serveLlms(req: Request): Response {
  if (req.method !== "GET" && req.method !== "HEAD") return new Response("Method not allowed", { status: 405, headers: { allow: "GET, HEAD" } });
  return new Response(req.method === "HEAD" ? null : llmsText(), {
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=300", "access-control-allow-origin": "*", "x-content-type-options": "nosniff" },
  });
}

class ToolError extends Error {}

const cache = new Map<string, { until: number; value: unknown }>();
export function resetMcpCache() { cache.clear(); }
function scopeKey(env: McpEnv, key: string) {
  return (env.STORAGE_ENV || "prod") + ":" + (env.CERT_CONTRACT_ID || "") + ":" + key;
}
async function cached<T>(env: McpEnv, key: string, load: () => Promise<T>, ttl = TTL): Promise<T> {
  const k = scopeKey(env, key);
  const hit = cache.get(k);
  if (hit && hit.until > Date.now()) return hit.value as T;
  const value = await load();
  cache.delete(k);
  if (cache.size >= 200) cache.delete(cache.keys().next().value as string);
  cache.set(k, { until: Date.now() + ttl, value });
  return value;
}

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
function redact(value: unknown): unknown {
  if (typeof value === "string") return value.replace(EMAIL, "[email removed]");
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined).map(([k, v]) => [k, redact(v)]));
  return value;
}
const text = (v: unknown) => (typeof v === "string" ? v : "");
const arr = <T,>(v: T[] | undefined | null): T[] => (Array.isArray(v) ? v : []);
function publicUrl(v: unknown): string | null {
  if (typeof v !== "string" || !v) return null;
  let decoded = v;
  try { decoded = decodeURIComponent(v); } catch {}
  EMAIL.lastIndex = 0;
  if (EMAIL.test(decoded)) { EMAIL.lastIndex = 0; return null; }
  EMAIL.lastIndex = 0;
  if (/^https?:\/\//i.test(v)) return v.replace(/^https?:\/\/cename\.lulox\.com\.ar(?=\/|$)/i, BASE);
  if (v.startsWith("/") && !v.startsWith("//")) return BASE + v;
  return null;
}
const profileUrl = (slug: string) => BASE + "/@" + slug;
const iso = (seconds: unknown) => {
  const n = Number(seconds);
  return Number.isFinite(n) && n > 0 ? new Date(n * 1000).toISOString() : null;
};

async function catalog(env: McpEnv, deps: McpDeps): Promise<{ profiles: Artist[]; truncated: boolean }> {
  return cached(env, "catalog", async () => {
    const profiles: Artist[] = [];
    let after = "profile:";
    let truncated = false;
    // Indexed primary-key range. Each query reads at most 20 profiles.
    for (let page = 0; page < 5; page++) {
      const { results } = await env.DB.prepare(
        "SELECT kv.key, kv.value FROM kv WHERE kv.key > ? AND kv.key < ? AND (kv.expires_at IS NULL OR kv.expires_at > ?) AND " + PUBLIC_PROFILE_FILTER + " ORDER BY kv.key LIMIT 20",
      ).bind(after, "profile:\uFFFF", Math.floor(Date.now() / 1000)).all<{ key: string; value: string }>();
      const rows = results || [];
      for (const row of rows) {
        try { const p = JSON.parse(row.value) as Artist; if (p && typeof p.slug === "string") profiles.push(p); } catch {}
      }
      if (rows.length < MAX) { truncated = false; break; }
      after = rows[rows.length - 1].key;
      truncated = true;
    }
    if (!profiles.some((p) => p.slug === KATHO_SLUG)) {
      if (truncated || !(await env.KV.get("profile:" + KATHO_SLUG))) {
        const katho = truncated ? await deps.getProfile(KATHO_SLUG) : KATHO;
        if (katho) profiles.unshift(katho);
      }
    }
    return {
      profiles: (await publicProfiles(env, profiles)).filter((p) => p.kind !== "collector" && arr(p.types).length),
      truncated,
    };
  });
}

function offers(p: Artist) {
  const card: MarketCard = {
    slug: p.slug, name: p.name, avatar: "", works: arr(p.works).slice(0, 1),
    types: arr(p.types), kinds: kindsOf({ kinds: p.kinds, types: arr(p.types) }),
  };
  return buildCatalog([card]);
}

function milestoneList(price: number, rate: ExchangeRate | null) {
  const total = BigInt(Math.round(price * 1e7));
  const parts = total > 0n ? splitQuarters(total) : [0n, 0n, 0n, 0n];
  return ["Budget", "Sketches", "JPG", "Finals"].map((name, i) => ({
    step: i + 1, name, percent: 25, amount_usd: Number(parts[i]) / 1e7,
    amount_usdc: Number(parts[i]) / 1e7, amount_ars: rate ? toArs(Number(parts[i]) / 1e7, rate.rate) : null, currency: "USDC",
  }));
}

function describeOffer(original: ReturnType<typeof buildCatalog>[number], p: Artist, rate: ExchangeRate | null) {
  const type = arr(p.types).find((x) => x.id === original.typeId);
  const item = withRate(original, rate?.rate);
  const listingCurrency = type?.priceCurrency === "ARS" ? "ARS" : "USDC";
  return {
    id: item.key,
    title: item.title,
    artist: { handle: p.slug, name: item.artist, url: profileUrl(p.slug) },
    description: text(type?.blurb),
    medium: item.medium,
    categories: item.kinds,
    price: {
      amount: item.priceUsdc, currency: "USD", payment: "test USDC",
      listing_currency: listingCurrency,
      listing_amount: listingCurrency === "ARS" ? type?.priceArs ?? null : item.priceUsdc,
      usdc: item.priceUsdc,
      ars: listingCurrency === "ARS" && validRate(type?.priceArs) ? Math.round(type!.priceArs!) : rate ? toArs(item.priceUsdc, rate.rate) : null,
    },
    delivery_days: typeof type?.deliveryDays === "number" ? type.deliveryDays : null,
    milestones: milestoneList(item.priceUsdc, rate),
    commission_url: BASE + item.href,
  };
}

async function searchCommissions(env: McpEnv, deps: McpDeps, a: Record<string, any>) {
  let kind: string | null = null;
  if (a.category !== undefined && String(a.category).trim() && fold(String(a.category).trim()) !== "all") {
    const c = fold(String(a.category).trim());
    const found = KINDS.find((k) => k.id === c || fold(k.es) === c || fold(k.en) === c);
    if (!found) throw new ToolError("Unknown category. Use one of: " + KINDS.map((k) => k.id).join(", ") + ".");
    kind = found.id;
  }
  if (a.min_price !== undefined && a.max_price !== undefined && a.min_price > a.max_price) throw new ToolError("min_price cannot be greater than max_price.");
  const { profiles, truncated } = await catalog(env, deps);
  const cards: MarketCard[] = profiles.map((p) => ({
    slug: p.slug, name: p.name, avatar: "", works: arr(p.works).slice(0, 1),
    types: arr(p.types), kinds: kindsOf({ kinds: p.kinds, types: arr(p.types) }),
  }));
  const bySlug = new Map(profiles.map((p) => [p.slug, p]));
  const rate = await getRate(env);
  const items = applyFilters(buildCatalog(cards).map((it) => withRate(it, rate?.rate)), { kind, query: a.query || "" }).filter((it) =>
    (a.min_price === undefined || it.priceUsdc >= a.min_price) &&
    (a.max_price === undefined || it.priceUsdc <= a.max_price));
  const limit = Math.min(MAX, a.limit ?? MAX);
  return {
    commissions: items.slice(0, limit).map((it) => describeOffer(it, bySlug.get(it.slug)!, rate)),
    exchange_rate: rateInfo(rate),
    total: items.length,
    ...(truncated ? { catalog_truncated: true } : {}),
    note: ORDER_NOTE,
  };
}

async function getArtist(env: McpEnv, deps: McpDeps, a: Record<string, any>) {
  const handle = String(a.handle).trim().replace(/^@/, "").toLowerCase();
  if (!SLUG_RE.test(handle)) throw new ToolError("Invalid artist handle. Use a handle such as kathonejo.");
  const artistInfo = await cached(env, "artist:" + handle, async () => {
    const p = await deps.getProfile(handle);
    if (!p) throw new ToolError("Artist not found.");
    return {
      artist: {
        handle: p.slug,
        ...(await isDemoProfile(env, p) ? { label: "Example" } : {}),
        name: text(p.name),
        tagline: text(p.tagline),
        bio: text(p.bio),
        place: text(p.place),
        avatar: publicUrl(p.avatar),
        categories: kindsOf({ kinds: p.kinds, types: arr(p.types) }),
        awards: arr(p.awards).filter((x) => typeof x === "string").slice(0, 8),
        portfolio: p.portfolio && publicUrl(p.portfolio.url) ? { label: text(p.portfolio.label), url: publicUrl(p.portfolio.url), note: text(p.portfolio.note) } : null,
        links: arr(p.links).filter((l) => l && publicUrl(l.url)).slice(0, 12).map((l) => ({ label: text(l.label), url: publicUrl(l.url), handle: text(l.handle) })),
        works: arr(p.works).slice(0, MAX).map((w) => ({ title: text(w.title), detail: text(w.detail), image: publicUrl(w.src) })),
        url: profileUrl(p.slug),
      },
      commissions: offers(p).slice(0, MAX).map((it) => describeOffer(it, p, null)),
      note: ORDER_NOTE,
      profileData: p,
    };
  });
  const { profileData, ...rest } = artistInfo;
  const rate = await getRate(env);
  return { ...rest, commissions: offers(profileData).slice(0, MAX).map((it) => describeOffer(it, profileData, rate)), exchange_rate: rateInfo(rate) };
}

function rateInfo(rate: ExchangeRate | null) {
  return rate ? { pair: "USDC/ARS", rate: rate.rate, source: rate.source, updated_at: rate.updatedAt } : null;
}

async function soroban(method: string, params: Record<string, unknown>): Promise<any> {
  const r = await fetch(RPC_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error("Stellar RPC unavailable");
  const j: any = await r.json();
  if (j.error || !j.result) throw new Error("Stellar RPC error");
  return j.result;
}

async function chainCertificate(contract: string, id: number): Promise<any | null> {
  const tx = new TransactionBuilder(new Account(READER, "0"), { fee: "100", networkPassphrase: Networks.TESTNET })
    .addOperation(new Contract(contract).call("certificate", nativeToScVal(id, { type: "u32" })))
    .setTimeout(30).build();
  const sim = await soroban("simulateTransaction", { transaction: tx.toXDR() });
  if (sim.error) {
    if (String(sim.error).includes("Error(Contract, #1)")) return null;
    throw new Error("Stellar certificate read failed");
  }
  if (!sim.results?.[0]?.xdr) throw new Error("Stellar certificate read failed");
  return scValToNative(xdr.ScVal.fromXDR(sim.results[0].xdr, "base64"));
}

type CertRef = { sha256: string; metadataCid: string; originalCid: string; scope: string; commissionId: number; escrow: string };
async function r2Text(env: McpEnv, key: string): Promise<string | null> {
  if (!env.MEDIA) return null;
  const o = await env.MEDIA.get(key);
  return o ? await o.text() : null;
}
const normHash = (v: unknown) => String(v || "").replace(/^sha256:/i, "").toLowerCase();
const cidOf = (v: unknown) => (typeof v === "string" && v.startsWith("ipfs://") ? v.slice(7) : null);
const ipfs = (cid: string | null) => cid ? { cid, uri: "ipfs://" + cid, url: "https://gateway.pinata.cloud/ipfs/" + cid } : null;

function rawCid(digest: Uint8Array): string {
  const bytes = [1, 0x55, 0x12, 0x20, ...digest];
  const alphabet = "abcdefghijklmnopqrstuvwxyz234567";
  let bits = 0, value = 0, out = "b";
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
    value &= (1 << bits) - 1;
  }
  if (bits > 0) out += alphabet[(value << (5 - bits)) & 31];
  return out;
}

async function person(env: McpEnv, deps: McpDeps, address: string) {
  return cached(env, "person:" + address, async () => {
    const slug = await deps.slugByAddress(address);
    if (slug) {
      const p = await deps.getProfile(slug);
      if (p) return { name: text(p.name), handle: p.slug, url: profileUrl(p.slug) };
    }
    const label = await env.KV.get("label:" + address);
    return { name: label || t.aCollector, handle: null, url: null };
  });
}

const txInfo = (hash: unknown, date?: string | null) =>
  typeof hash === "string" && HASH.test(hash) ? { hash, explorer_url: txLink(hash), ...(date ? { date } : {}) } : null;

async function certificateEvents(contract: string, id: number, issuedAt: number, mint: string | null) {
  const topic = (name: string) => [
    nativeToScVal(name, { type: "symbol" }).toXDR("base64"),
    nativeToScVal(id, { type: "u32" }).toXDR("base64"),
  ];
  const [health, mintTx] = await Promise.all([
    soroban("getHealth", {}),
    mint ? soroban("getTransaction", { hash: mint }).catch(() => null) : Promise.resolve(null),
  ]);
  const oldest = Number(health.oldestLedger);
  const latest = Number(health.latestLedger);
  let start: number;
  if (mintTx?.status === "SUCCESS" && Number(mintTx.ledger) >= oldest) {
    start = Number(mintTx.ledger);
  } else {
    // Start a little before the estimated mint ledger. Ledger time is about five seconds.
    const age = Math.max(0, Number(health.latestLedgerCloseTime) - issuedAt);
    start = Math.max(oldest, latest - Math.ceil(age / 4) - 120);
  }
  const retained = issuedAt >= Number(health.oldestLedgerCloseTime);
  const filters = [{ type: "contract", contractIds: [contract], topics: [topic("mint"), topic("transfer")] }];
  const events: any[] = [];
  let cursor = "";
  let complete = false;
  for (let page = 0; page < 6; page++) {
    const res = await soroban("getEvents", cursor
      ? { filters, pagination: { cursor, limit: MAX } }
      : { startLedger: start, filters, pagination: { limit: MAX } });
    events.push(...(res.events || []));
    cursor = res.cursor || "";
    let at = 0;
    try { at = Number(BigInt(cursor.split("-")[0]) >> 32n); } catch {}
    if (!cursor || at >= Number(res.latestLedger || latest) || events.length >= MAX) {
      complete = events.length < MAX && !!cursor && at >= Number(res.latestLedger || latest);
      break;
    }
  }
  const mine = events.filter((e) => {
    try {
      return e.contractId === contract && e.inSuccessfulContractCall !== false && Number(scValToNative(xdr.ScVal.fromXDR(e.topic[1], "base64"))) === id;
    } catch { return false; }
  });
  const named = (e: any) => { try { return scValToNative(xdr.ScVal.fromXDR(e.topic[0], "base64")); } catch { return ""; } };
  return {
    mint: mine.find((e) => named(e) === "mint") || null,
    transfers: mine.filter((e) => named(e) === "transfer").slice(0, MAX),
    complete: retained && complete,
  };
}

async function verifyCertificate(env: McpEnv, deps: McpDeps, a: Record<string, any>) {
  const id = typeof a.certificate === "string" && /^\d{1,10}$/.test(a.certificate.trim()) ? Number(a.certificate.trim()) : a.certificate;
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id <= 0 || id > 0xffffffff) throw new ToolError("certificate must be a positive certificate number, for example 100006.");
  const tw = id > TW_ID_BASE;
  const chainId = tw ? id - TW_ID_BASE : id;
  const contract = tw ? env.CERT_CONTRACT_ID : CONTRACT_ID;
  if (!contract) throw new ToolError("Certificate not found.");

  return cached(env, "cert:" + id, async () => {
    const [c, refText] = await Promise.all([
      chainCertificate(contract, chainId),
      r2Text(env, "certref/" + contract + "/" + chainId + ".json"),
    ]);
    if (!c) throw new ToolError("Certificate not found.");
    let ref: CertRef | null = null;
    try { ref = refText ? JSON.parse(refText) as CertRef : null; } catch {}
    const commissionId = Number(c.commission_id);
    const chainCid = cidOf(c.work_url);

    const [artist, collector, owner, rec, metaText, own] = await Promise.all([
      person(env, deps, String(c.artist)),
      person(env, deps, String(c.collector)),
      person(env, deps, String(c.owner)),
      tw ? env.KV.get<TwRecord>("tw:c:" + commissionId, "json") : Promise.resolve(null),
      ref?.metadataCid ? r2Text(env, "certmeta/" + ref.scope + "/" + ref.metadataCid + ".json") : Promise.resolve(null),
      tw ? Promise.resolve(null) : readOwnCommission(commissionId).catch(() => null),
    ]);
    const matchingRecord = rec && Number(rec.certId) === chainId && Number(commissionId) === rec.id ? rec : null;
    const storedMint = matchingRecord?.txs?.mint || null;
    const events = await certificateEvents(contract, chainId, Number(c.issued_at), storedMint).catch(() => null);

    let metadata: any = null;
    let metadataCidMatches: boolean | null = null;
    if (metaText && ref?.metadataCid) {
      try {
        metadata = JSON.parse(metaText);
        // IPFS stores the metadata pretty-printed, while the R2 copy is compact.
        const pinned = JSON.stringify(metadata, null, 2);
        const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(pinned)));
        if (ref.metadataCid.startsWith("bafkrei")) metadataCidMatches = rawCid(digest) === ref.metadataCid;
      } catch { metadataCidMatches = false; }
    }

    const checks: Record<string, boolean> = {};
    if (ref) {
      checks.sha256 = normHash(ref.sha256) === normHash(c.work_hash);
      if (ref.metadataCid) checks.metadata_cid = ref.metadataCid === chainCid;
      checks.commission = Number(ref.commissionId) === commissionId;
    }
    if (metadata) {
      if (metadataCidMatches !== null) checks.metadata_content = metadataCidMatches;
      checks.metadata_original = (cidOf(metadata.original?.ipfs) || null) === (ref?.originalCid || null);
      checks.metadata_fields = Number(metadata.commission_id) === commissionId &&
        metadata.artist === c.artist && metadata.collector === c.collector &&
        normHash(metadata.sha256) === normHash(c.work_hash);
    } else if (ref?.metadataCid) {
      checks.metadata_content = false;
    }
    if (tw && rec) {
      checks.commission_record = !!matchingRecord && rec.artist === c.artist && rec.collector === c.collector;
    }
    if (own) checks.commission_record = Number(own.cert_id) === chainId && own.artist === c.artist && own.collector === c.collector;

    const chainMint = events?.mint?.txHash || null;
    if (storedMint && chainMint) checks.mint_transaction = storedMint === chainMint;
    const mintHash = chainMint || storedMint;

    // The original CID itself is a content hash when it is a raw CIDv1.
    let originalCidMatches: boolean | null = null;
    if (ref?.originalCid?.startsWith("bafkrei") && HASH.test(normHash(c.work_hash))) {
      const h = normHash(c.work_hash);
      const bytes = new Uint8Array(h.match(/../g)!.map((x) => parseInt(x, 16)));
      originalCidMatches = rawCid(bytes) === ref.originalCid;
      checks.original_cid = originalCidMatches;
    }

    const failed = Object.values(checks).some((v) => !v);
    const partial = !events || !events.complete;
    const mintDate = events?.mint?.ledgerClosedAt || iso(c.issued_at);
    const transfers = (events?.transfers || []).map((e) => txInfo(e.txHash, e.ledgerClosedAt)).filter(Boolean);
    const holderSlug = collector.handle;

    return {
      certificate: id,
      title: text(c.title).split(" · ")[0],
      artist,
      commissioned_by: collector,
      current_owner: owner,
      dates: {
        commissioned_at: iso(matchingRecord?.createdAt ?? own?.created_at),
        issued_at: iso(c.issued_at),
        ...(transfers.length ? { last_transfer_at: (transfers[transfers.length - 1] as any).date || null } : {}),
      },
      price: { amount: Number(c.amount) / 1e7, currency: "USD", payment: "test USDC" },
      commission_id: commissionId,
      ipfs: {
        metadata: ipfs(ref?.metadataCid || chainCid),
        original: ipfs(ref?.originalCid || null),
      },
      sha256: HASH.test(normHash(c.work_hash)) ? normHash(c.work_hash) : null,
      transactions: {
        mint: txInfo(mintHash, mintHash ? mintDate : null),
        transfers,
        history_complete: !partial,
        ...(!events ? { note: "Transaction history is temporarily unavailable." } :
          partial ? { note: "Stellar RPC keeps recent events only, and the available history may be incomplete." } : {}),
      },
      verification: {
        matches_on_chain: failed ? false : Object.keys(checks).length ? true : null,
        status: failed ? "mismatch" : Object.keys(checks).length ? "match" : "not_available",
        checks,
      },
      network: "Stellar testnet",
      contract: { id: contract, explorer_url: EXPERT + "/contract/" + contract },
      url: (holderSlug ? BASE + "/@" + holderSlug : BASE + "/") + "#/certificado/" + id,
    };
  }, 60_000);
}

async function readOwnCommission(id: number): Promise<any | null> {
  const tx = new TransactionBuilder(new Account(READER, "0"), { fee: "100", networkPassphrase: Networks.TESTNET })
    .addOperation(new Contract(CONTRACT_ID).call("get", nativeToScVal(id, { type: "u32" })))
    .setTimeout(30).build();
  const sim = await soroban("simulateTransaction", { transaction: tx.toXDR() });
  if (sim.error || !sim.results?.[0]?.xdr) return null;
  return scValToNative(xdr.ScVal.fromXDR(sim.results[0].xdr, "base64"));
}

type Prop = { type: string | string[]; description: string; minimum?: number; maximum?: number; maxLength?: number; enum?: string[] };
const annotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const schema = (properties: Record<string, Prop>, required: string[] = []) => ({ type: "object", properties, required, additionalProperties: false });

export const MCP_TOOLS = [
  {
    name: "search_commissions",
    title: "Search art commissions",
    description: "Search public art commission offers by text, category and price in USDC. Offers are listed by artists in USDC or ARS and are always paid in USDC. Returns links to commission and sign on CENAME.",
    inputSchema: schema({
      query: { type: "string", maxLength: 200, description: "Text to search in the title, technique, artist or category." },
      category: { type: "string", maxLength: 60, description: "Category in English or Spanish: " + KINDS.map((k) => k.id).join(", ") + "." },
      min_price: { type: "number", minimum: 0, description: "Minimum price in USD." },
      max_price: { type: "number", minimum: 0, description: "Maximum price in USD." },
      limit: { type: "integer", minimum: 1, maximum: MAX, description: "Maximum number of results, up to 20." },
    }),
    annotations,
  },
  {
    name: "get_artist",
    title: "Get artist",
    description: "Get an artist's public profile and the commissions offered by that artist.",
    inputSchema: schema({ handle: { type: "string", maxLength: 30, description: "Artist handle, for example kathonejo." } }, ["handle"]),
    annotations,
  },
  {
    name: "verify_certificate",
    title: "Verify certificate",
    description: "Read a public certificate of origin and compare its stored data with Stellar testnet.",
    inputSchema: schema({ certificate: { type: ["integer", "string"], description: "Certificate number, for example 100006." } }, ["certificate"]),
    annotations,
  },
  {
    name: "how_it_works",
    title: "How CENAME works",
    description: "Explain the commission steps, fees and dispute process using the text published by CENAME.",
    inputSchema: schema({ lang: { type: "string", enum: ["en", "es"], description: "Language. English by default." } }),
    annotations,
  },
];

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, GET, OPTIONS",
  "access-control-allow-headers": "content-type, accept, mcp-protocol-version, mcp-session-id",
};
const reply = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...CORS, ...headers } });
const rpcError = (id: unknown, code: number, message: string, status = 200) =>
  reply({ jsonrpc: "2.0", id: id ?? null, error: { code, message } }, status);
const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === "object" && !Array.isArray(v);

async function readLimited(req: Request): Promise<string | null> {
  const max = 16_384;
  if (Number(req.headers.get("content-length") || 0) > max) return null;
  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) { await reader.cancel(); return null; }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) { all.set(c, offset); offset += c.byteLength; }
  return new TextDecoder().decode(all);
}

async function rateLimited(req: Request, env: McpEnv, deps: McpDeps): Promise<boolean> {
  if (req.headers.has("cookie") && deps.exempt && await deps.exempt(req)) return false;
  const ip = req.headers.get("cf-connecting-ip") || "local";
  const minute = Math.floor(Date.now() / 60_000);
  const key = "rl:mcp:" + minute + ":" + ip;
  const row = await env.DB.prepare(
    "INSERT INTO kv (key, value, expires_at, metadata) VALUES (?, '1', ?, NULL) ON CONFLICT(key) DO UPDATE SET value = CAST(kv.value AS INTEGER) + 1 RETURNING value",
  ).bind(key, (minute + 2) * 60).first<{ value: string }>();
  return Number(row?.value || 0) > MCP_RATE_LIMIT;
}

function validate(tool: typeof MCP_TOOLS[number], args: Record<string, any>): string | null {
  const props = tool.inputSchema.properties as Record<string, Prop>;
  for (const k of tool.inputSchema.required) if (args[k] === undefined) return "Missing argument: " + k + ".";
  for (const [k, v] of Object.entries(args)) {
    const p = Object.prototype.hasOwnProperty.call(props, k) ? props[k] : null;
    if (!p) return "Unknown argument: " + k + ".";
    const types = Array.isArray(p.type) ? p.type : [p.type];
    const ok = types.some((type) =>
      type === "string" ? typeof v === "string" :
      type === "number" ? typeof v === "number" && Number.isFinite(v) :
      type === "integer" ? typeof v === "number" && Number.isSafeInteger(v) : false);
    if (!ok) return "Invalid argument: " + k + ".";
    if (typeof v === "string" && p.maxLength !== undefined && v.length > p.maxLength) return "Argument too long: " + k + ".";
    if (typeof v === "number" && ((p.minimum !== undefined && v < p.minimum) || (p.maximum !== undefined && v > p.maximum))) return "Argument out of range: " + k + ".";
    if (p.enum && !p.enum.includes(v)) return "Invalid argument: " + k + ".";
  }
  return null;
}

export async function handleMcp(req: Request, env: McpEnv, deps: McpDeps): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  try {
    if (await rateLimited(req, env, deps)) {
      const wait = 60 - Math.floor((Date.now() / 1000) % 60);
      return reply({ jsonrpc: "2.0", id: null, error: { code: -32000, message: "Too many requests. Try again in a minute." } }, 429, { "retry-after": String(wait) });
    }
  } catch (e) {
    console.error("mcp rate limit", e);
    return rpcError(null, -32603, "Service temporarily unavailable.", 503);
  }
  if (req.method === "GET") {
    return reply({
      name: "CENAME",
      transport: "streamable-http",
      description: "Public read-only MCP server. Send JSON-RPC 2.0 requests with POST.",
      documentation: BASE + "/llms.txt",
    }, 405, { allow: "POST, OPTIONS" });
  }
  if (req.method !== "POST") return new Response(null, { status: 405, headers: { ...CORS, allow: "POST, OPTIONS" } });

  const body = await readLimited(req);
  if (body === null) return rpcError(null, -32600, "Request too large.", 413);
  let m: unknown;
  try { m = JSON.parse(body); } catch { return rpcError(null, -32700, "Parse error.", 400); }
  if (!isObj(m) || m.jsonrpc !== "2.0") return rpcError(null, -32600, "Invalid Request.", 400);

  if (m.method === undefined) {
    if ("id" in m && ("result" in m || "error" in m)) return new Response(null, { status: 202, headers: CORS });
    return rpcError(null, -32600, "Invalid Request.", 400);
  }
  if (typeof m.method !== "string") return rpcError(null, -32600, "Invalid Request.", 400);
  if (!("id" in m)) return new Response(null, { status: 202, headers: CORS });
  if (!(typeof m.id === "string" || typeof m.id === "number")) return rpcError(null, -32600, "Invalid Request.", 400);

  const id = m.id;
  const params = m.params === undefined ? {} : m.params;
  if (!isObj(params)) return rpcError(id, -32602, "Invalid params.");
  const ok = (result: unknown) => reply({ jsonrpc: "2.0", id, result });

  switch (m.method) {
    case "initialize": {
      const requested = params.protocolVersion;
      return ok({
        protocolVersion: typeof requested === "string" && VERSIONS.includes(requested) ? requested : VERSIONS[1],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "cename", title: "CENAME", version: "1.0.0" },
        instructions: ORDER_NOTE,
      });
    }
    case "ping":
      return ok({});
    case "tools/list":
      return ok({ tools: MCP_TOOLS });
    case "tools/call": {
      const tool = MCP_TOOLS.find((x) => x.name === params.name);
      if (!tool) return rpcError(id, -32602, "Unknown tool.");
      const args = params.arguments === undefined ? {} : params.arguments;
      if (!isObj(args)) return rpcError(id, -32602, "Invalid arguments.");
      const invalid = validate(tool, args);
      if (invalid) return ok({ content: [{ type: "text", text: invalid }], isError: true });
      try {
        const data =
          tool.name === "search_commissions" ? await searchCommissions(env, deps, args) :
          tool.name === "get_artist" ? await getArtist(env, deps, args) :
          tool.name === "verify_certificate" ? await verifyCertificate(env, deps, args) :
          howItWorks(args.lang === "es" ? "es" : "en");
        const clean = redact(data) as Record<string, unknown>;
        return ok({ content: [{ type: "text", text: JSON.stringify(clean) }], structuredContent: clean, isError: false });
      } catch (e) {
        if (e instanceof ToolError) return ok({ content: [{ type: "text", text: e.message }], isError: true });
        console.error("mcp tool", tool.name, e);
        return ok({ content: [{ type: "text", text: "The requested data is temporarily unavailable." }], isError: true });
      }
    }
    default:
      return rpcError(id, -32601, "Method not found.");
  }
}
