// Gaian v2 (sandbox): cash out testnet USDC to Argentine pesos (ARS) by paying an Argentine QR.
// Signed gateway: every request carries X-Gaian-Key / X-Gaian-Signature / X-Gaian-Timestamp / X-Request-ID.
// The secret never leaves the Worker.
import { StrKey, TransactionBuilder, Networks } from "@stellar/stellar-sdk";

export interface GaianEnv {
  KV: { get(k: string, t?: any): Promise<any>; put(k: string, v: string, o?: any): Promise<void> };
  GAIAN_KEY?: string;
  GAIAN_SECRET?: string;
  GAIAN_BASE_URL?: string;
}
type Session = { address?: string; email?: string; kind?: string } | null;

const DEFAULT_BASE = "https://sandbox.gaian.network";
const STELLAR_CHAIN_ID = 148;
const USDC_TESTNET = "USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
/** AR limits in the Gaian docs are in USD (0.70 to 500), so only a sane ARS range is checked here and Gaian enforces the rest. */
const MIN_ARS = 1;
const MAX_ARS = 5_000_000;
const PER_MIN = 120;
const PRIVILEGED = new Set(["lucianoolivabianco@gmail.com"]);

const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

// ---------- signing ----------

/** Top-level keys sorted alphabetically, compact. Nested values keep their own order. "" when there is no body. */
export function canonicalBody(payload: unknown): string {
  if (payload === undefined || payload === null) return "";
  if (typeof payload !== "object" || Array.isArray(payload)) return JSON.stringify(payload);
  const sorted: Record<string, unknown> = {};
  for (const k of Object.keys(payload as object).sort()) sorted[k] = (payload as Record<string, unknown>)[k];
  return JSON.stringify(sorted);
}

/** base64url that keeps the "=" padding (Gaian rejects a signature without it). */
export function b64urlPadded(bytes: ArrayBuffer): string {
  let s = "";
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_");
}

export async function signGaian(secret: string, apiKey: string, method: string, path: string, query: string, body: string, timestamp: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const msg = apiKey + method.toUpperCase() + path + query + body + timestamp;
  return b64urlPadded(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg)));
}

export class GaianError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string) { super(code); this.status = status; this.code = code; }
}

async function gaian(env: GaianEnv, method: string, path: string, payload?: unknown, query = "", quiet404 = false): Promise<any> {
  const body = method === "GET" || payload === undefined ? "" : canonicalBody(payload);
  const ts = Math.floor(Date.now() / 1000).toString();
  const sig = await signGaian(env.GAIAN_SECRET!, env.GAIAN_KEY!, method, path, query, body, ts);
  let r: Response;
  try {
    r = await fetch((env.GAIAN_BASE_URL || DEFAULT_BASE).replace(/\/+$/, "") + path + (query ? "?" + query : ""), {
      method,
      headers: {
        "content-type": "application/json",
        "user-agent": "cename-worker",
        "X-Gaian-Key": env.GAIAN_KEY!,
        "X-Gaian-Signature": sig,
        "X-Gaian-Timestamp": ts,
        "X-Request-ID": crypto.randomUUID(),
      },
      body: body || undefined,
    });
  } catch {
    throw new GaianError(502, "gaian_unreachable");
  }
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (quiet404 && r.status === 404) throw new GaianError(404, "NOT_FOUND");
    const code = String(j?.error?.code || j?.code || "HTTP_" + r.status);
    console.warn("gaian " + method + " " + path + " -> " + r.status + " " + code);
    throw new GaianError(r.status, code);
  }
  return j?.data !== undefined ? j.data : j;
}

// ---------- validation ----------

export function parsePrepare(b: any): { qrString: string; amountArs: number; fromAddress: string } | string {
  if (!b || typeof b !== "object") return "bad_request";
  const qr = typeof b.qrString === "string" ? b.qrString.trim() : "";
  if (!qr || qr.length > 2000) return "bad_qr";
  const amt = typeof b.amountArs === "number" ? b.amountArs : typeof b.amountArs === "string" && b.amountArs.trim() !== "" ? Number(b.amountArs.replace(",", ".")) : NaN;
  if (!Number.isFinite(amt) || amt < MIN_ARS || amt > MAX_ARS) return "bad_amount";
  const from = typeof b.fromAddress === "string" ? b.fromAddress.trim() : "";
  if (!StrKey.isValidEd25519PublicKey(from)) return "bad_address";
  return { qrString: qr, amountArs: Math.round(amt * 100) / 100, fromAddress: from };
}

const ID_RE = /^[A-Za-z0-9_-]{3,80}$/;

// ---------- helpers ----------

export const gaianConfigured = (env: GaianEnv) => !!(env.GAIAN_KEY && env.GAIAN_SECRET);

async function throttled(env: GaianEnv, req: Request, s: Session): Promise<boolean> {
  if (s?.kind === "google" && s.email && PRIVILEGED.has(s.email.trim().toLowerCase())) return false;
  const ip = req.headers.get("cf-connecting-ip") || "local";
  const k = "rl:gaian:" + ip;
  const n = Number((await env.KV.get(k)) || 0);
  if (n >= PER_MIN) return true;
  await env.KV.put(k, String(n + 1), { expirationTtl: 60 });
  return false;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Sandbox-only test identity, derived from the wallet so each wallet gets its own. No real person's data. */
export function sandboxKyc(address: string) {
  const tag = address.slice(1, 13).toLowerCase();
  return {
    email: "cename-sandbox-" + tag + "@example.com",
    firstName: "Cename", lastName: "Sandbox", dateOfBirth: "1990-01-15",
    nationality: "AR", type: "ID_CARD", nationalId: "SBX" + address.slice(1, 15), expiryDate: "2035-01-01",
    addressLine1: "Av Siempre Viva 123", city: "Buenos Aires", countryOfResidence: "AR", occupation: "OCC9",
  };
}

const marketStatus = (m: any, c: string): string => String(m?.markets?.[c]?.status || "NOT_STARTED");
const is409 = (e: unknown) => e instanceof GaianError && e.status === 409;

async function gaianUser(env: GaianEnv, address: string): Promise<string> {
  const k = "gaian:user:" + address;
  // The Gaian user that owns this wallet is the source of truth (a wallet links to one user only).
  const byWallet = async () => {
    try { const u = await gaian(env, "GET", "/api/v2/users/wallet/" + encodeURIComponent(address), undefined, "", true); return String(u?.userId || u?.id || ""); }
    catch (e) { if (e instanceof GaianError && e.status === 404) return ""; throw e; }
  };
  const existing = await byWallet();
  if (existing) { await env.KV.put(k, existing); return existing; }
  const saved = await env.KV.get(k);
  if (saved) return String(saved);
  const u = await gaian(env, "POST", "/api/v2/users");
  const id = String(u?.userId || "");
  if (!id) throw new GaianError(502, "gaian_no_user");
  try { await gaian(env, "POST", "/api/v2/users/" + encodeURIComponent(id) + "/wallets", { address, chain: "stellar" }); }
  catch (e) {
    if (!is409(e)) throw e;
    const owner = await byWallet();
    if (owner) { await env.KV.put(k, owner); return owner; }
  }
  await env.KV.put(k, id);
  return id;
}

/** Makes sure the sandbox user can transact in AR. Submits test KYC once, then polls market access for a few seconds. */
async function ensureArApproved(env: GaianEnv, userId: string, address: string): Promise<boolean> {
  const path = "/api/v2/users/" + encodeURIComponent(userId) + "/markets";
  let st = marketStatus(await gaian(env, "GET", path), "AR");
  if (st === "APPROVED") return true;
  if (st === "REJECTED") return false;
  if (st === "NOT_STARTED") {
    await gaian(env, "POST", "/api/v2/users/" + encodeURIComponent(userId) + "/kyc", sandboxKyc(address)).catch((e) => { if (!is409(e)) throw e; });
  }
  for (let i = 0; i < 8; i++) {
    await sleep(1500);
    st = marketStatus(await gaian(env, "GET", path), "AR");
    if (st === "APPROVED") return true;
    if (st === "REJECTED") return false;
  }
  return false;
}

function fail(e: unknown): Response {
  if (e instanceof GaianError) {
    const map: Record<string, string> = {
      QR_INVALID: "bad_qr", QR_UNSUPPORTED_TEMPLATE: "bad_qr", QR_COUNTRY_MISMATCH: "bad_qr",
      USER_NOT_ELIGIBLE: "kyc_pending", CONFLICT: "quote_expired",
      ERR_AMOUNT_BELOW_MIN: "amount_limits", ERR_AMOUNT_ABOVE_MAX: "amount_limits",
    };
    const code = map[e.code] || (e.status === 401 || e.status === 403 ? "gaian_auth" : "gaian_error");
    return json({ error: code, gaian: e.code }, code === "gaian_auth" ? 502 : 400);
  }
  console.warn("gaian unexpected error");
  return json({ error: "gaian_error" }, 502);
}

const num = (v: unknown) => (v === undefined || v === null ? null : Number(v));

// ---------- XDR checks ----------

/** True when the XDR is exactly an order this wallet placed through Gaian (stored server-side). */
export async function isGaianOrderXdr(env: GaianEnv, address: string, xdrStr: string): Promise<boolean> {
  const ids = ((await env.KV.get("gaian:orders:" + address, "json")) as string[] | null) || [];
  for (const id of ids) {
    const o = (await env.KV.get("gaian:order:" + id, "json")) as { xdr?: string } | null;
    if (o?.xdr && o.xdr === xdrStr) return true;
  }
  return false;
}

/** The unsigned tx must be sourced by the payer and only move funds from the payer through payments or path payments. */
export function checkOrderXdr(xdrStr: string, from: string): { ok: true } | { ok: false; why: string } {
  let tx: any;
  try { tx = TransactionBuilder.fromXDR(xdrStr, Networks.TESTNET); } catch { return { ok: false, why: "bad_xdr" }; }
  if ("innerTransaction" in tx) return { ok: false, why: "fee_bump" };
  if (tx.source !== from) return { ok: false, why: "source" };
  if (!tx.operations.length) return { ok: false, why: "no_ops" };
  for (const o of tx.operations) {
    if (o.source && o.source !== from) return { ok: false, why: "op_source" };
    if (!["payment", "pathPaymentStrictReceive", "pathPaymentStrictSend"].includes(o.type)) return { ok: false, why: "op_type" };
  }
  if (tx.signatures?.length) return { ok: false, why: "already_signed" };
  return { ok: true };
}

// ---------- router ----------

export async function gaianApi(req: Request, env: GaianEnv, url: URL, session: Session): Promise<Response> {
  const p = url.pathname, method = req.method;
  if (!session || !session.address) return json({ error: "login_required" }, 401);
  const me = session.address;
  if (await throttled(env, req, session)) return json({ error: "too_many" }, 429);

  if (p === "/api/gaian/rate" && method === "GET") {
    if (!gaianConfigured(env)) return json({ available: false, configured: false });
    const country = (url.searchParams.get("country") || "AR").toUpperCase();
    if (!/^[A-Z]{2}$/.test(country)) return json({ error: "bad_request" }, 400);
    const ck = "gaian:rate:" + country;
    const cached = await env.KV.get(ck, "json");
    if (cached) return json(cached);
    try {
      const d = await gaian(env, "GET", "/api/v2/exchange-rate", undefined, "country=" + country);
      const r = (d?.rates || []).find((x: any) => x.country === country);
      const out = r ? { available: true, configured: true, country, fiatCurrency: r.fiatCurrency, exchangeRate: r.exchangeRate, capturedAt: r.capturedAt } : { available: false, configured: true };
      await env.KV.put(ck, JSON.stringify(out), { expirationTtl: 300 });
      return json(out);
    } catch (e) { return fail(e); }
  }

  if (!gaianConfigured(env)) return json({ error: "gaian_off" }, 503);

  try {
    if (p === "/api/gaian/prepare" && method === "POST") {
      const v = parsePrepare(await req.json().catch(() => null));
      if (typeof v === "string") return json({ error: v }, 400);
      if (v.fromAddress !== me) return json({ error: "not_your_wallet" }, 403);
      const userId = await gaianUser(env, me);
      if (!(await ensureArApproved(env, userId, me))) return json({ error: "kyc_pending" }, 409);
      const q = await gaian(env, "POST", "/api/v2/quote", {
        qrString: v.qrString, amount: v.amountArs, chainId: STELLAR_CHAIN_ID, settlementCurrency: "USDC",
        userId, fromAddress: me, country: "AR",
      });
      if (!q?.quoteId) throw new GaianError(502, "gaian_no_quote");
      await env.KV.put("gaian:quote:" + q.quoteId, JSON.stringify({ address: me, userId }), { expirationTtl: 900 });
      return json({
        quoteId: q.quoteId, fiatAmount: num(q.fiatAmount), fiatCurrency: q.fiatCurrency || "ARS",
        settlementAmount: q.settlementAmount, settlementCurrency: q.settlementCurrency || "USDC",
        exchangeRate: q.exchangeRate, protocolFeeUsd: q.protocolFeeUsd ?? null, minimumFeeUsd: q.minimumFeeUsd ?? null,
        qrInfo: q.qrInfo ? { beneficiaryName: q.qrInfo.beneficiaryName ?? null, bankName: q.qrInfo.bankName ?? null, qrProvider: q.qrInfo.qrProvider ?? null } : null,
        expiresAt: q.expiresAt ?? null,
      });
    }

    if (p === "/api/gaian/order" && method === "POST") {
      const b = (await req.json().catch(() => null)) as any;
      const quoteId = typeof b?.quoteId === "string" ? b.quoteId : "";
      if (!ID_RE.test(quoteId)) return json({ error: "bad_request" }, 400);
      const owned = (await env.KV.get("gaian:quote:" + quoteId, "json")) as { address: string } | null;
      if (!owned || owned.address !== me) return json({ error: "quote_expired" }, 409);
      const o = await gaian(env, "POST", "/api/v2/orders", { quoteId });
      if (!o?.orderId || !o?.encodedTransaction) throw new GaianError(502, "gaian_no_order");
      const chk = checkOrderXdr(String(o.encodedTransaction), me);
      if (!chk.ok) { console.warn("gaian order xdr rejected: " + chk.why); return json({ error: "bad_order_tx" }, 502); }
      await env.KV.put("gaian:order:" + o.orderId, JSON.stringify({ address: me, xdr: o.encodedTransaction, memo: o.memo ?? null }), { expirationTtl: 86400 });
      const ids = ((await env.KV.get("gaian:orders:" + me, "json")) as string[] | null) || [];
      await env.KV.put("gaian:orders:" + me, JSON.stringify([o.orderId, ...ids.filter((x) => x !== o.orderId)].slice(0, 10)), { expirationTtl: 86400 });
      return json({ orderId: o.orderId, encodedTransaction: o.encodedTransaction, memo: o.memo ?? null, depositAddress: o.depositAddress ?? null, expiresAt: o.expiresAt ?? null, settlementAmount: o.settlementAmount ?? null, tokenAddress: o.tokenAddress ?? USDC_TESTNET });
    }

    if (p === "/api/gaian/verify" && method === "POST") {
      const b = (await req.json().catch(() => null)) as any;
      const orderId = typeof b?.orderId === "string" ? b.orderId : "";
      const hash = typeof b?.transactionHash === "string" ? b.transactionHash.toLowerCase() : "";
      if (!ID_RE.test(orderId) || !/^[a-f0-9]{64}$/.test(hash)) return json({ error: "bad_request" }, 400);
      const owned = (await env.KV.get("gaian:order:" + orderId, "json")) as { address: string } | null;
      if (!owned || owned.address !== me) return json({ error: "not_found" }, 404);
      const v = await gaian(env, "POST", "/api/v2/orders/" + encodeURIComponent(orderId) + "/verify", { transactionHash: hash });
      return json({ status: v?.status ?? null, statusLabel: v?.statusLabel ?? null, reasonCode: v?.reasonCode ?? null, message: v?.message ?? null, transactionHash: hash });
    }

    const sm = p.match(/^\/api\/gaian\/status\/([A-Za-z0-9_-]{3,80})$/);
    if (sm && method === "GET") {
      const owned = (await env.KV.get("gaian:order:" + sm[1], "json")) as { address: string } | null;
      if (!owned || owned.address !== me) return json({ error: "not_found" }, 404);
      const o = await gaian(env, "GET", "/api/v2/orders/" + encodeURIComponent(sm[1]));
      return json({ orderId: sm[1], status: o?.status ?? null, statusLabel: o?.statusLabel ?? null, fiatAmount: num(o?.fiatAmount), fiatCurrency: o?.fiatCurrency ?? null, settlementAmount: o?.settlementAmount ?? null, transactionHash: o?.transactionHash ?? null });
    }
  } catch (e) { return fail(e); }

  return json({ error: "not_found" }, 404);
}
