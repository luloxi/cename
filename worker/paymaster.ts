// Paymaster: CENAME pays the Stellar testnet network fee of a user's signed transaction with a fee-bump transaction.
// The sponsor is the Worker account already used by the faucet (FAUCET_SECRET). Only CENAME transactions are sponsored,
// so this cannot be used as an open fee relay.
import { Address, FeeBumpTransaction, Keypair, Networks, Transaction, TransactionBuilder, rpc} from "@stellar/stellar-sdk";
import { CONTRACT_ID, CONTRACT_V1, CONTRACT_V2, RPC_URL, USDC_ISSUER } from "../src/config.ts";
import { isBlogAdminEmail } from "../src/blog.ts";
/** Same key and lookup as builtFor in trustless.ts (transactions the Worker built for Trustless Work escrows). */
async function builtFor(env: PaymasterEnv, xdrStr: string): Promise<string | null> {
  let h: string;
  try { h = Buffer.from((TransactionBuilder.fromXDR(xdrStr, Networks.TESTNET) as Transaction).hash()).toString("hex"); } catch { return null; }
  const p = (await env.KV.get("tw:tx:" + h, "json")) as { signer?: string } | null;
  return p?.signer ?? null;
}

export interface PaymasterEnv {
  KV: { get(k: string, t?: any): Promise<any>; put(k: string, v: string, o?: any): Promise<void> };
  FAUCET_SECRET?: string;
  CERT_CONTRACT_ID?: string;
}
type Session = { address?: string; email?: string; kind?: string } | null;

/** Highest inner fee we sponsor: 1 XLM. CENAME transactions cost far less. */
export const MAX_INNER_FEE = 10_000_000;
/** Fee-bump fee per operation, in stroops. */
const BUMP_BASE_FEE = "1000";
const PER_HOUR = 60;
const MAX_XDR = 30_000;

const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

const CLASSIC_OPS = new Set(["payment", "pathPaymentStrictReceive", "pathPaymentStrictSend", "changeTrust"]);

/** Contract id and function of an invokeHostFunction operation, as plain values (stellar-sdk 17 exposes them as objects). */
function invoked(o: any): { contract: string; fn: string } | null {
  const val = (x: any) => (typeof x === "function" ? x() : x);
  const f: any = o.func ? val(o.func.invokeContract ?? null) : null;
  if (!f) return null;
  let contract = "";
  try { contract = Address.fromScAddress(val(f.contractAddress)).toString(); } catch { return null; }
  const raw = val(f.functionName);
  const fn = typeof raw === "string" ? raw : raw?.bytes ? Buffer.from(raw.bytes).toString() : String(raw);
  return { contract, fn };
}

export type Check = { ok: true; tx: Transaction } | { ok: false; why: string };

/**
 * Structural checks that need no storage: a signed testnet transaction (not a fee bump), a sane fee, and only
 * operations CENAME uses. Contract calls are allowed only on CENAME contracts here; Trustless Work escrow calls
 * are allowed by the caller when the Worker built that exact transaction.
 */
export function checkSponsorable(xdrStr: string, allowedContracts: Set<string>): Check {
  let tx: Transaction | FeeBumpTransaction;
  try { tx = TransactionBuilder.fromXDR(xdrStr, Networks.TESTNET); } catch { return { ok: false, why: "bad_xdr" }; }
  if (tx instanceof FeeBumpTransaction || "innerTransaction" in tx) return { ok: false, why: "fee_bump" };
  const t = tx as Transaction;
  if (!t.operations.length || t.operations.length > 10) return { ok: false, why: "ops" };
  if (!t.signatures.length) return { ok: false, why: "unsigned" };
  if (!(Number(t.fee) <= MAX_INNER_FEE)) return { ok: false, why: "fee_too_high" };
  for (const o of t.operations as any[]) {
    if (o.source && o.source !== t.source) return { ok: false, why: "op_source" };
    if (o.type === "invokeHostFunction") {
      const i = invoked(o);
      if (!i) return { ok: false, why: "host_function" };
      if (!allowedContracts.has(i.contract)) return { ok: false, why: "contract" };
      continue;
    }
    if (!CLASSIC_OPS.has(o.type)) return { ok: false, why: "op_type" };
    if (o.type === "changeTrust") {
      const a = o.line;
      if (!a || a.code !== "USDC" || a.issuer !== USDC_ISSUER) return { ok: false, why: "asset" };
    } else {
      const assets = [o.asset, o.sendAsset, o.destAsset].filter(Boolean);
      if (!assets.length || assets.some((a: any) => a.code !== "USDC" || a.issuer !== USDC_ISSUER)) return { ok: false, why: "asset" };
    }
  }
  return { ok: true, tx: t };
}

export const innerHash = (t: Transaction) => Buffer.from(t.hash()).toString("hex");

async function throttled(env: PaymasterEnv, req: Request, s: Session): Promise<boolean> {
  if (s?.kind === "google" && isBlogAdminEmail(s.email)) return false;
  const ip = req.headers.get("cf-connecting-ip") || "local";
  const k = "rl:paymaster:" + ip;
  const n = Number((await env.KV.get(k)) || 0);
  if (n >= PER_HOUR) return true;
  await env.KV.put(k, String(n + 1), { expirationTtl: 3600 });
  return false;
}

export function sponsorKey(env: PaymasterEnv): Keypair | null {
  try { return env.FAUCET_SECRET ? Keypair.fromSecret(env.FAUCET_SECRET) : null; } catch { return null; }
}

/** Wraps a signed inner transaction in a fee bump signed by the sponsor. */
export function feeBump(sponsor: Keypair, inner: Transaction): FeeBumpTransaction {
  const fb = TransactionBuilder.buildFeeBumpTransaction(sponsor, BUMP_BASE_FEE, inner, Networks.TESTNET);
  fb.sign(sponsor);
  return fb;
}

const server = () => new rpc.Server(RPC_URL);

/** Submits a fee bump through RPC and waits for it. Returns the outer hash (the one explorers show for fee bumps). */
export async function submitBump(fb: FeeBumpTransaction): Promise<{ hash: string; status: string }> {
  const s = server();
  const sent = await s.sendTransaction(fb);
  if (sent.status === "ERROR") return { hash: sent.hash, status: "ERROR" };
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    const r = await s.getTransaction(sent.hash);
    if (r.status !== "NOT_FOUND") return { hash: sent.hash, status: r.status };
  }
  return { hash: sent.hash, status: "PENDING" };
}

/** Full validation, including storage-backed allowances (Trustless Work transactions built by this Worker, Gaian orders). */
export async function validateForSponsor(env: PaymasterEnv, xdrStr: string): Promise<Check> {
  const contracts = new Set([CONTRACT_ID, CONTRACT_V1, CONTRACT_V2, env.CERT_CONTRACT_ID].filter(Boolean) as string[]);
  const c = checkSponsorable(xdrStr, contracts);
  if (c.ok || c.why !== "contract") return c;
  // A Trustless Work transaction the Worker built and handed to the user: its hash is remembered server-side.
  if (await builtFor(env, xdrStr).catch(() => null)) return checkSponsorable(xdrStr, new Set([...contracts, ...twContracts(xdrStr)]));
  return c;
}

function twContracts(xdrStr: string): string[] {
  const t = TransactionBuilder.fromXDR(xdrStr, Networks.TESTNET) as Transaction;
  return (t.operations as any[]).map((o) => (o.type === "invokeHostFunction" ? invoked(o)?.contract : null)).filter(Boolean) as string[];
}

export async function paymasterApi(req: Request, env: PaymasterEnv, session: Session): Promise<Response> {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const sponsor = sponsorKey(env);
  if (!sponsor) return json({ error: "paymaster_off" }, 503);
  if (await throttled(env, req, session)) return json({ error: "too_many" }, 429);
  const b = (await req.json().catch(() => null)) as { xdr?: unknown } | null;
  const xdrStr = typeof b?.xdr === "string" ? b.xdr : "";
  if (!xdrStr || xdrStr.length > MAX_XDR) return json({ error: "bad_xdr" }, 400);
  const c = await validateForSponsor(env, xdrStr);
  if (!c.ok) return json({ error: "not_sponsored", why: c.why }, 400);
  const fb = feeBump(sponsor, c.tx);
  try {
    const r = await submitBump(fb);
    if (r.status !== "SUCCESS") return json({ error: "submit_failed", status: r.status, hash: r.hash }, 502);
    return json({ hash: r.hash, innerHash: innerHash(c.tx), sponsor: sponsor.publicKey() });
  } catch (e) {
    console.error("paymaster", String((e as Error)?.message || e).slice(0, 200));
    return json({ error: "submit_failed" }, 502);
  }
}
