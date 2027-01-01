import { Account, Address, Asset, xdr, BASE_FEE, Contract, Horizon, Keypair, Networks, Operation, StrKey, TransactionBuilder, hash, nativeToScVal, rpc, scValToNative } from "@stellar/stellar-sdk";
import { CONTRACT_ID, FAUCET_LOAD_USDC, FAUCET_MAX_BALANCE_USDC, HORIZON_URL, RPC_URL, USDC_ISSUER, USDC_SAC } from "../src/config";
import { IMAGE_TYPES, KATHO, KATHO_SLUG, LIMITS, RESERVED, SLUG_RE, checkProfile, kindsOf, validateProfile, type Artist } from "../src/artist";
import { KATHO_EXAMPLES, type StoredReview } from "../src/reviews";
import { bindKV, type D1KV } from "./d1kv";
import { demoMarks, isDemoProfile, markDemo, namedDemoItem, offerKey, PUBLIC_PROFILE_FILTER, publicProfiles, recordProfileDemo } from "./demo";
import { paymasterApi } from "./paymaster";
import { migrateStep, newMigration, passkeyApi, passkeysOn, readSmartSigner, verifyAssertion, type MigrationProgress } from "./passkey";
import { builtFor, handleTrustless, trustlessConfigured, trustlessEnabled, trustlessParties, type TrustlessEnv } from "./trustless";
import { isTrustlessId } from "../src/escrow/mapping";
import { askOwnListed } from "../src/newsletter";
import { blogApi, blogHtml, isBlogAdmin } from "./blog";
import { parseProfileRoute, profilePath, profileTabLabel } from "../src/profileRoutes";
import { isBlogAdminEmail } from "../src/blog.ts";
import { getContact, sendEventMails, setContact } from "./mail";
import { gaianApi, isGaianOrderXdr } from "./gaian";
import { handleMcp, serveLlms } from "./mcp";
import { attachQuote, badPasskeyCreate, badSponsoredCreate, commissionPrice, currentPriceMatches, getRate, insertQuote, legacyPrice, makeQuote, normalizeProfilePrices, priceError, rateApi, saveOfferPrices, savedPrice } from "./pricing";
import { priceFields, validRate, withRate } from "../src/currency";
import { certificateStorage, ipfsPreview, prepareOwnFinals, settleOwnCertificate, storeOriginal, ORIGINAL_MAX_BYTES, type StorageEnv } from "./storage";

interface Env extends TrustlessEnv { ASSETS: Fetcher; FAUCET_SECRET: string; DB: D1Database; KV: D1KV; MEDIA: R2Bucket; GOOGLE_CLIENT_ID?: string; PUBLIC_BASE_URL?: string; WALLET_KEY?: string; VAPID_PUBLIC?: string; VAPID_JWK?: string; EMAIL?: { send: (m: any) => Promise<any> }; EMAIL_FROM?: string; NEWSLETTER_SITE_SECRET?: string; RESEND_API_KEY?: string; MAIL_DRY_RUN?: string; GAIAN_KEY?: string; GAIAN_SECRET?: string; GAIAN_BASE_URL?: string; PINATA_JWT?: string; PASSKEYS?: string; STORAGE_ENV?: string; }
type Session = { address?: string; email?: string; username?: string; name?: string; kind?: "wallet" | "google" | "password" | "passkey" };

const USDC = new Asset("USDC", USDC_ISSUER);
const json = (d: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(d), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...headers } });
const COOKIE = "cename_sess";
const DEFAULT_BASE_URL = "https://cename.com.ar";
const KNOWN_HOSTS = new Set(["cename.com.ar", "www.cename.com.ar"]);
const baseUrl = (env: { PUBLIC_BASE_URL?: string }) => (env.PUBLIC_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, "");
const linkBase = (env: { PUBLIC_BASE_URL?: string }, url?: URL) => (url && KNOWN_HOSTS.has(url.host) ? url.origin : baseUrl(env));

const SESSION_TTL = 60 * 60 * 24 * 7;

function verifySep53(address: string, message: string, sigB64: string) {
  const payload = hash(Buffer.concat([Buffer.from("Stellar Signed Message:\n"), Buffer.from(message)]));
  return Keypair.fromPublicKey(address).verify(payload, Buffer.from(sigB64, "base64"));
}
const rand = () => [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, "0")).join("");

async function getSession(req: Request, env: Env): Promise<Session | null> {
  const m = (req.headers.get("cookie") || "").match(new RegExp(`${COOKIE}=([a-f0-9]{48})`));
  if (!m) return null;
  return (await env.KV.get(`sess:${m[1]}`, "json")) as Session | null;
}
async function newSession(env: Env, s: Session) {
  const id = rand();
  await env.KV.put(`sess:${id}`, JSON.stringify(s), { expirationTtl: SESSION_TTL });
  return `${COOKIE}=${id}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_TTL}`;
}

async function getProfile(env: Env, slug: string): Promise<Artist | null> {
  const v = (await env.KV.get(`profile:${slug}`, "json")) as Artist | null;
  const base = v || (slug === KATHO_SLUG ? { ...KATHO } : null);
  if (!base) return null;
  const terms = (await env.KV.get(`terms:${slug}`, "json")) as Artist["terms"] | null;
  if (terms) base.terms = terms;
  return base;
}
async function saveTerms(env: Env, slug: string, terms: Artist["terms"] | undefined) {
  if (!terms) return;
  await env.KV.put(`terms:${slug}`, JSON.stringify(terms));
}
async function slugByAddress(env: Env, address: string) {
  if (address === KATHO.address && !(await env.KV.get(`profile:${KATHO_SLUG}`))) return KATHO_SLUG;
  return env.KV.get(`addr:${address}`);
}
const canEdit = (s: Session | null, p: Artist) => !!s && ((!!s.address && s.address === p.address) || (!!s.email && !!p.googleEmail && s.email.toLowerCase() === p.googleEmail.toLowerCase()));
type APIProfileFields = Artist & { isDemo?: boolean };
const publicProfile = (p: Artist) => { const { googleEmail, ...rest } = p; return { ...rest, hasGoogle: !!googleEmail }; };

/** Test USDC for a passkey smart account: SAC transfer, since a C address has no classic account or trustline. */
async function faucetSmart(env: Env, address: string) {
  const server = new rpc.Server("https://soroban-testnet.stellar.org");
  const sac = new Contract(USDC_SAC);
  const reader = new Account(Keypair.random().publicKey(), "0");
  const balTx = new TransactionBuilder(reader, { fee: "100", networkPassphrase: Networks.TESTNET }).addOperation(sac.call("balance", new Address(address).toScVal())).setTimeout(30).build();
  const balSim = await server.simulateTransaction(balTx);
  const bal = rpc.Api.isSimulationError(balSim) || !balSim.result ? 0 : Number(scValToNative(balSim.result.retval)) / 1e7;
  if (bal >= FAUCET_MAX_BALANCE_USDC) return json({ error: "enough" }, 400);
  const kp = Keypair.fromSecret(env.FAUCET_SECRET);
  for (let i = 0; i < 4; i++) {
    try {
      const src = await server.getAccount(kp.publicKey());
      const tx = new TransactionBuilder(src, { fee: "1000000", networkPassphrase: Networks.TESTNET })
        .addOperation(sac.call("transfer", new Address(kp.publicKey()).toScVal(), new Address(address).toScVal(), nativeToScVal(BigInt(FAUCET_LOAD_USDC) * 10_000_000n, { type: "i128" }))).setTimeout(60).build();
      const prepared = await server.prepareTransaction(tx);
      prepared.sign(kp);
      const sent = await server.sendTransaction(prepared);
      if (sent.status === "ERROR") throw new Error("send");
      for (let j = 0; j < 30; j++) {
        const r = await server.getTransaction(sent.hash);
        if (r.status === "SUCCESS") return json({ hash: sent.hash });
        if (r.status === "FAILED") throw new Error("failed");
        await new Promise((r) => setTimeout(r, 1000));
      }
    } catch { await new Promise((r) => setTimeout(r, 800 + Math.random() * 1500)); }
  }
  return json({ error: "faucet_failed" }, 502);
}

async function migratePasskey(req: Request, env: Env): Promise<Response> {
  if (!passkeysOn(req, env)) return json({ error: "passkeys_off" }, 404);
  const s = await getSession(req, env);
  const owner = s && ownerOf(s);
  if (!s || !owner) return json({ error: "no_embedded" }, 401);
  const b = (await req.json().catch(() => null)) as any;
  if (!b?.contractId) return json({ error: "bad_request" }, 400);
  if (await env.KV.get(`migrated:${owner}`)) return json({ error: "already_migrated" }, 409);
  let state = (await env.KV.get(`migrating:${owner}`, "json")) as MigrationProgress | null;
  if (!state) {
    if (!b?.nonce || !b?.clientDataJSON || !b?.authenticatorData || !b?.signature || !b?.credentialId) return json({ error: "bad_request" }, 400);
    if ((await env.KV.get(`pkchal:${b.nonce}`)) !== "1") return json({ error: "challenge_expired" }, 400);
    const signer = await readSmartSigner(String(b.contractId)).catch(() => null);
    if (!signer) return json({ error: "not_smart_account" }, 400);
    const bad = await verifyAssertion(b, String(b.nonce), signer);
    if (bad) return json({ error: "bad_signature", why: bad }, 403);
    await env.KV.delete(`pkchal:${b.nonce}`);
    state = newMigration(String(b.contractId), [CONTRACT_ID, env.CERT_CONTRACT_ID || ""]);
    await env.KV.put(`migrating:${owner}`, JSON.stringify(state));
  } else if (state.to !== String(b.contractId)) {
    return json({ error: "migration_pending", to: state.to }, 409);
  }
  const w = await walletFor(env, owner);
  const old = await w.kp();
  state = await migrateStep(old, state, USDC_SAC);
  await env.KV.put(`migrating:${owner}`, JSON.stringify(state));
  if (state.stage !== "done") return json({ ok: false, pending: true, to: state.to, stage: state.stage });
  const result = { to: state.to, usdc: state.usdc, xlm: state.xlm, certificates: state.certificates, xlmLeft: state.xlmLeft };
  const slug = await env.KV.get(`addr:${w.address}`);
  if (slug) {
    const prof = (await env.KV.get(`profile:${slug}`, "json")) as Artist | null;
    if (prof && prof.address === w.address) {
      prof.address = state.to;
      await env.KV.put(`profile:${slug}`, JSON.stringify(prof));
      await env.KV.put(`addr:${prof.address}`, slug);
    }
  }
  await env.KV.put(`migrated:${owner}`, JSON.stringify({ from: w.address, to: state.to, at: Date.now(), result }));
  await env.KV.delete(`migrating:${owner}`);
  const cookie = await newSession(env, { kind: "passkey", address: state.to, email: s.email, name: s.name });
  return json({ ok: true, from: w.address, ...result }, 200, { "set-cookie": cookie });
}

async function faucet(req: Request, env: Env) {
  const { address } = (await req.json().catch(() => ({}))) as { address?: string };
  if (address && StrKey.isValidContract(address) && passkeysOn(req, env)) return faucetSmart(env, address);
  if (!address || !StrKey.isValidEd25519PublicKey(address)) return json({ error: "bad_address" }, 400);
  const server = new Horizon.Server("https://horizon-testnet.stellar.org");
  let dest;
  try { dest = await server.loadAccount(address); } catch { return json({ error: "no_account" }, 400); }
  const line = dest.balances.find((b: any) => b.asset_code === "USDC" && b.asset_issuer === USDC.issuer) as any;
  if (!line) return json({ error: "no_trustline" }, 400);
  if (Number(line.balance) >= FAUCET_MAX_BALANCE_USDC) return json({ error: "enough" }, 400);
  const kp = Keypair.fromSecret(env.FAUCET_SECRET);
  for (let i = 0; i < 4; i++) {
    try {
      const src = await server.loadAccount(kp.publicKey());
      const tx = new TransactionBuilder(src, { fee: "1000", networkPassphrase: Networks.TESTNET })
        .addOperation(Operation.payment({ destination: address, asset: USDC, amount: String(FAUCET_LOAD_USDC) })).setTimeout(60).build();
      tx.sign(kp);
      const r = await server.submitTransaction(tx); return json({ hash: r.hash });
    } catch { await new Promise((r) => setTimeout(r, 800 + Math.random() * 1500)); }
  }
  return json({ error: "faucet_failed" }, 502);
}

const b64 = (u: ArrayBuffer | Uint8Array) => Buffer.from(u instanceof Uint8Array ? u : new Uint8Array(u)).toString("base64");
const unb64 = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(Buffer.from(s, "base64"));
async function aesKey(env: Env) {
  if (!env.WALLET_KEY) throw new Error("wallet_off");
  const raw = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("cename-wallet:" + env.WALLET_KEY));
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}
type Vault = { address: string; iv: string; ct: string; created: number };
async function walletFor(env: Env, owner: string): Promise<{ address: string; kp: () => Promise<Keypair> }> {
  const k = `wallet:${owner}`;
  let v = (await env.KV.get(k, "json")) as Vault | null;
  if (!v) {
    const kp = Keypair.random();
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(env), new TextEncoder().encode(kp.secret()));
    v = { address: kp.publicKey(), iv: b64(iv), ct: b64(ct), created: Date.now() };
    await env.KV.put(k, JSON.stringify(v));
  }
  const vv = v;
  return { address: vv.address, kp: async () => Keypair.fromSecret(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(vv.iv) }, await aesKey(env), unb64(vv.ct)))) };
}
const ownerOf = (s: Session) => (s.kind === "google" && s.email ? `g:${s.email}` : s.kind === "password" && s.username ? `u:${s.username}` : null);
async function pbkdf2(password: string, salt: Uint8Array<ArrayBuffer>) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  return b64(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 100000 }, key, 256));
}
const USER_RE = /^[a-z0-9_.]{3,32}$/;
const LOGIN_EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,120}\.[^\s@]{2,24}$/;
async function passwordAuth(req: Request, env: Env): Promise<Response> {
  const b = (await req.json().catch(() => null)) as { username?: string; password?: string; mode?: string } | null;
  const username = String(b?.username || "").trim().toLowerCase(), password = String(b?.password || "");
  if ((!USER_RE.test(username) && !LOGIN_EMAIL_RE.test(username)) || password.length < 8 || password.length > 200) return json({ error: "bad_credentials_format" }, 400);
  const ip = req.headers.get("cf-connecting-ip") || "x";
  const rl = `rl:${username}:${ip}`;
  const tries = Number((await env.KV.get(rl)) || 0);
  if (tries >= 8) return json({ error: "too_many" }, 429);
  const uk = `user:${username}`;
  const u = (await env.KV.get(uk, "json")) as { salt: string; hash: string } | null;
  if (b?.mode === "signup") {
    if (u) return json({ error: "user_taken" }, 409);
    const salt = crypto.getRandomValues(new Uint8Array(16));
    await env.KV.put(uk, JSON.stringify({ salt: b64(salt), hash: await pbkdf2(password, salt), created: Date.now() }));
  } else {
    // constant work whether or not the user exists
    const h = await pbkdf2(password, u ? unb64(u.salt) : new Uint8Array(16));
    if (!u || h !== u.hash) { await env.KV.put(rl, String(tries + 1), { expirationTtl: 600 }); return json({ error: "bad_credentials" }, 403); }
  }
  const w = await walletFor(env, `u:${username}`);
  const display = username.includes("@") ? username.split("@")[0] : username;
  await rememberLabel(env, w.address, display);
  const moved = (await env.KV.get(`migrated:u:${username}`, "json")) as { to?: string } | null;
  const emailField = username.includes("@") ? { email: username } : {};
  if (moved?.to) return json({ ok: true, address: moved.to }, 200, { "set-cookie": await newSession(env, { kind: "passkey", username, ...emailField, address: moved.to, name: display }) });
  return json({ ok: true, address: w.address }, 200, { "set-cookie": await newSession(env, { kind: "password", username, ...emailField, address: w.address, name: display }) });
}
async function walletSign(req: Request, env: Env): Promise<Response> {
  const s = await getSession(req, env);
  const owner = s && ownerOf(s);
  if (!s || !owner) return json({ error: "no_embedded" }, 401);
  const b = (await req.json().catch(() => null)) as { xdr?: string } | null;
  let tx;
  try { tx = TransactionBuilder.fromXDR(String(b?.xdr || ""), Networks.TESTNET); } catch { return json({ error: "bad_xdr" }, 400); }
  const w = await walletFor(env, owner);
  const src = "innerTransaction" in tx ? tx.innerTransaction.source : tx.source;
  if (src !== w.address) return json({ error: "not_your_tx" }, 403);
  const ops = "innerTransaction" in tx ? tx.innerTransaction.operations : tx.operations;
  if (ops.some((o: any) => o.source && o.source !== w.address)) return json({ error: "not_your_tx" }, 403);
  if ((await builtFor(env, String(b?.xdr))) !== w.address && !(await isGaianOrderXdr(env, w.address, String(b?.xdr)))) {
    const bad = await checkCreate(env, ops);
    if (bad) return json({ error: bad }, 400);
  }
  tx.sign(await w.kp());
  return json({ xdr: tx.toXDR() });
}
async function checkCreate(env: Env, ops: any[]): Promise<string | null> {
  for (const o of ops) {
    if (o.type !== "invokeHostFunction") continue;
    // stellar-sdk 17 exposes the host function as plain objects; older versions as XDR unions
    const f: any = typeof o.func?.invokeContract === "function" ? o.func.invokeContract() : o.func?.invokeContract;
    if (!f) return "bad_op";
    const val = (x: any) => (typeof x === "function" ? x() : x);
    const fnRaw = val.call(f, f.functionName);
    const fn = typeof fnRaw === "string" ? fnRaw : fnRaw?.bytes ? Buffer.from(fnRaw.bytes).toString() : String(fnRaw);
    const ca = val.call(f, f.contractAddress);
    let cid = ""; try { cid = Address.fromScAddress(ca).toString(); } catch { try { cid = scValToNative(xdr.ScVal.scvAddress(ca)); } catch {} }
    if (cid !== CONTRACT_ID && cid !== env.CERT_CONTRACT_ID) return "bad_contract";
    if (fn !== "create") continue;
    const a = (val.call(f, f.args) as any[]).map((x: any) => scValToNative(x));
    const artist = String(a[1]), total = BigInt(a[5]), royaltyBps = Number(a[7]);
    if (!(await currentPriceMatches(env, artist, total, royaltyBps, String(a[0])))) return "bad_price";
  }
  return null;
}
async function priceMatches(env: Env, artist: string, total: bigint, royaltyBps: number): Promise<boolean> {
  return currentPriceMatches(env, artist, total, royaltyBps);
}

async function normalizedProfileError(env: Env, p: Artist): Promise<Response | null> {
  try { await normalizeProfilePrices(env, p); return null; }
  catch (e) { const r = priceError(e); if (r) return r; throw e; }
}

async function quoteApi(req: Request, env: Env): Promise<Response> {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const s = await getSession(req, env);
  if (!isBlogAdmin(s as any) && !(s?.email && isBlogAdminEmail(s.email))) {
    const ip = req.headers.get("cf-connecting-ip") || "local";
    const minute = Math.floor(Date.now() / 60_000);
    const row = await env.DB.prepare(
      "INSERT INTO kv (key, value, expires_at, metadata) VALUES (?, '1', ?, NULL) ON CONFLICT(key) DO UPDATE SET value = CAST(kv.value AS INTEGER) + 1 RETURNING value",
    ).bind("rl:quote:" + minute + ":" + ip, (minute + 2) * 60).first<{ value: string }>();
    if (Number(row?.value || 0) > 30) return json({ error: "too_many" }, 429);
  }
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b || typeof b !== "object" || Array.isArray(b)) return json({ error: "bad_request" }, 400);
  try {
    const q = await makeQuote(env, { slug: b.slug, typeId: b.typeId, artist: b.artist, collector: b.collector });
    await insertQuote(env, q);
    return json({ id: q.id, total: q.total, royaltyBps: q.royalty_bps, ...savedPrice(q) });
  } catch (e) { const r = priceError(e); if (r) return r; throw e; }
}
const sha256hex = async (t: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map((x) => x.toString(16).padStart(2, "0")).join("");
function rejectProfile(p: Artist, slug = p?.slug): Response | null {
  const pr = checkProfile(p);
  if (!pr) return null;
  console.warn(`profile rejected slug=${slug} path=${pr.path} rule=${pr.rule}${pr.limit === undefined ? "" : ` limit=${pr.limit}`}`);
  return json({ error: `invalid_${validateProfile(p)}`, field: pr.path, rule: pr.rule, limit: pr.limit }, 400);
}

async function profileProof(req: Request, env: Env, s: Session, slug: string, body: string): Promise<{ ok: boolean; proof?: any }> {
  const digest = await sha256hex(body);
  const msg = `CENAME profile\n${slug}\n${digest}`;
  const owner = ownerOf(s);
  if (owner) {
    const w = await walletFor(env, owner);
    const kp = await w.kp();
    const sig = b64(kp.sign(hash(Buffer.concat([Buffer.from("Stellar Signed Message:\n"), Buffer.from(msg)]))));
    return { ok: true, proof: { by: w.address, kind: s.kind, digest, sig, at: Date.now() } };
  }
  if (s.kind === "passkey" && s.address) return { ok: true, proof: { by: s.address, kind: "passkey", digest, at: Date.now() } };
  const sig = req.headers.get("x-cename-sig");
  if (!s.address || !sig) return { ok: false };
  let ok = false;
  try { ok = verifySep53(s.address, msg, sig); } catch {}
  return ok ? { ok: true, proof: { by: s.address, kind: "wallet", digest, sig, at: Date.now() } } : { ok: false };
}

let jwksCache: { at: number; keys: any[] } | null = null;
const b64uDec = (s: string) => Uint8Array.from(Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64"));
const b64uEnc = (u: Uint8Array | ArrayBuffer) => Buffer.from(u instanceof Uint8Array ? u : new Uint8Array(u)).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function rememberLabel(env: Env, address: string, name?: string) {
  const n = String(name || "").trim().slice(0, 80);
  if (address && n) await env.KV.put(`label:${address}`, n);
}
async function verifyGoogle(token: string, aud: string): Promise<{ email: string; name?: string } | null> {
  const [h, p, sg] = token.split(".");
  if (!h || !p || !sg) return null;
  const head = JSON.parse(Buffer.from(b64uDec(h)).toString()), claims = JSON.parse(Buffer.from(b64uDec(p)).toString());
  if (head.alg !== "RS256") return null;
  if (!jwksCache || Date.now() - jwksCache.at > 3600_000) jwksCache = { at: Date.now(), keys: ((await (await fetch("https://www.googleapis.com/oauth2/v3/certs")).json()) as any).keys };
  const jwk = jwksCache.keys.find((k) => k.kid === head.kid);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64uDec(sg), new TextEncoder().encode(`${h}.${p}`));
  const now = Date.now() / 1000;
  if (!ok || claims.aud !== aud || !["accounts.google.com", "https://accounts.google.com"].includes(claims.iss) || !(claims.exp > now) || claims.email_verified !== true || !claims.email) return null;
  const name = String(claims.name || claims.given_name || "").trim().slice(0, 80);
  return { email: String(claims.email).toLowerCase(), name: name || undefined };
}

type Notif = { email: string; emailOn: boolean; subs: { endpoint: string }[]; latest?: { id: number; title: string; body?: string; href?: string; at: number; slug: string } };
type InboxItem = { id: string; at: number; kind: string; title: string; href: string; read: boolean; commissionId: number };
type Inbox = { items: InboxItem[]; subs: { endpoint: string }[] };
const INBOX_KINDS = new Set(["commissioned", "accepted", "sketches", "sketches_ok", "jpg", "finals", "cert", "review", "extension", "extension_ok", "extension_no"]);
const getNotif = async (env: Env, slug: string) => ((await env.KV.get(`notif:${slug}`, "json")) as Notif | null) || { email: "", emailOn: false, subs: [] };
const getInbox = async (env: Env, address: string): Promise<Inbox> => ((await env.KV.get(`inbox:${address}`, "json")) as Inbox | null) || { items: [], subs: [] };
const targetOf = (kind: string, artist: string, collector: string) => {
  if (kind === "commissioned" || kind === "sketches_ok" || kind === "review" || kind === "extension_ok" || kind === "extension_no") return artist;
  return collector;
};
async function vapidAuth(env: Env, endpoint: string) {
  const jwk = JSON.parse(env.VAPID_JWK!);
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const enc = (o: unknown) => b64uEnc(new TextEncoder().encode(JSON.stringify(o)));
  const unsigned = `${enc({ typ: "JWT", alg: "ES256" })}.${enc({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: baseUrl(env) })}`;
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(unsigned));
  return `vapid t=${unsigned}.${b64uEnc(sig)}, k=${env.VAPID_PUBLIC}`;
}
async function sendPush(env: Env, n: Notif): Promise<{ sent: number; gone: string[] }> {
  if (!env.VAPID_JWK || !env.VAPID_PUBLIC) return { sent: 0, gone: [] };
  let sent = 0; const gone: string[] = [];
  await Promise.all(n.subs.map(async (s) => {
    try {
      const r = await fetch(s.endpoint, { method: "POST", headers: { TTL: "86400", Urgency: "high", Authorization: await vapidAuth(env, s.endpoint), "Content-Length": "0" } });
      if (r.status === 404 || r.status === 410) gone.push(s.endpoint); else if (r.ok) sent++;
    } catch {}
  }));
  return { sent, gone };
}
async function commissionHref(env: Env, id: number, artist: string): Promise<{ slug: string; href: string }> {
  const meta = (await env.KV.get(`cmeta:${CONTRACT_ID}:${id}`, "json")) as { slug?: string } | null;
  const slug = meta?.slug || (await slugByAddress(env, artist)) || KATHO_SLUG;
  return { slug, href: `/@${slug}#/encargo/${id}` };
}
const PUSH_COPY: Record<string, (title: string, id: number) => { title: string; body: string }> = {
  commissioned: (title, id) => ({ title: `Nuevo encargo Nº ${id}`, body: title }),
  accepted: (title) => ({ title: "Aceptaron tu encargo", body: title }),
  sketches: (title) => ({ title: "Llegaron los bocetos", body: title }),
  sketches_ok: (title) => ({ title: "Aprobaron los bocetos", body: title }),
  jpg: (title) => ({ title: "Llegó el JPG", body: title }),
  finals: (title) => ({ title: "Llegaron los finales", body: title }),
  cert: (title) => ({ title: "Ya está el certificado", body: title }),
  review: (title) => ({ title: "Dejaron una reseña", body: title }),
  extension: (title) => ({ title: "Pidieron una prórroga", body: title }),
  extension_ok: (title) => ({ title: "Aceptaron la prórroga", body: title }),
  extension_no: (title) => ({ title: "No aceptaron la prórroga", body: title }),
};
async function deliverAlert(env: Env, address: string, item: InboxItem, latest: NonNullable<Notif["latest"]>): Promise<number> {
  const box = await getInbox(env, address);
  box.items = [item, ...box.items.filter((x) => x.id !== item.id)].slice(0, 80);
  const pushTargets: { endpoint: string }[] = [...box.subs];
  const slug = await slugByAddress(env, address);
  let artistNotif: Notif | null = null;
  if (slug) {
    artistNotif = await getNotif(env, slug);
    artistNotif.latest = latest;
    for (const sub of artistNotif.subs) if (!pushTargets.some((s) => s.endpoint === sub.endpoint)) pushTargets.push(sub);
  }
  const packed: Notif = { email: "", emailOn: false, subs: pushTargets, latest };
  const push = await sendPush(env, packed);
  box.subs = box.subs.filter((s) => !push.gone.includes(s.endpoint));
  await env.KV.put(`inbox:${address}`, JSON.stringify(box));
  if (slug && artistNotif) {
    artistNotif.subs = artistNotif.subs.filter((s) => !push.gone.includes(s.endpoint));
    await env.KV.put(`notif:${slug}`, JSON.stringify(artistNotif));
  }
  return push.sent;
}
async function postAlert(env: Env, kind: string, id: number, c: { artist: string; collector: string; title: string }): Promise<{ ok: true; push: number; to: string }> {
  const to = targetOf(kind, c.artist, c.collector);
  const { slug, href } = await commissionHref(env, id, c.artist);
  const copy = (PUSH_COPY[kind] || PUSH_COPY.commissioned)(c.title, id);
  const at = Date.now();
  const item: InboxItem = { id: `${kind}:${id}:${at}`, at, kind, title: c.title, href, read: false, commissionId: id };
  const latest = { id, title: copy.title, body: copy.body, href, at, slug };
  const sent = await deliverAlert(env, to, item, latest);
  return { ok: true, push: sent, to };
}

async function nameForAddress(env: Env, address: string): Promise<string> {
  const slug = await slugByAddress(env, address);
  const p = slug ? await getProfile(env, slug) : null;
  return p?.name || (address === KATHO.address ? KATHO.name : "") || "";
}
async function mailForEvent(env: Env, kind: string, id: number, c: { artist: string; collector: string; title: string; total?: number; cert_id?: number }) {
  const { slug, href } = await commissionHref(env, id, c.artist);
  const [artistName, collectorName] = await Promise.all([nameForAddress(env, c.artist), nameForAddress(env, c.collector)]);
  const n = await getNotif(env, slug);
  const base = baseUrl(env);
  await sendEventMails(env, {
    kind, id, artist: c.artist, collector: c.collector,
    artistFallbackEmail: n.emailOn && n.email ? n.email : undefined,
    data: () => ({ id, title: String(c.title || "").split(" · ")[0], artistName: artistName || slug, collectorName: collectorName || "quien encargó la obra", total: c.total || undefined, certId: c.cert_id || undefined,
      link: base + href, certLink: c.cert_id ? base + "/@" + slug + "#/certificado/" + c.cert_id : undefined }),
  });
}
async function notifyCommission(req: Request, env: Env, url?: URL): Promise<Response> {
  const b = (await req.json().catch(() => null)) as { id?: number } | null;
  const id = Number(b?.id);
  if (!Number.isInteger(id) || id <= 0) return json({ error: "bad_request" }, 400);
  const doneKey = `notified:${CONTRACT_ID}:${id}`;
  if (await env.KV.get(doneKey)) return json({ ok: true, already: true });
  const c = await commissionParties(env, id);
  if (!c) return json({ error: "not_found" }, 404);
  await env.KV.put(doneKey, "1", { expirationTtl: 60 * 60 * 24 * 90 });
  const out = await postAlert(env, "commissioned", id, c);
  await mailForEvent(env, "commissioned", id, c).catch(() => {});
  const slug = (await commissionHref(env, id, c.artist)).slug;
  let mailed = false;
  const n = await getNotif(env, slug);
  if (n.emailOn && n.email && env.EMAIL && env.EMAIL_FROM) {
    const link = `${linkBase(env, url)}/@${slug}#/encargo/${id}`;
    try {
      await env.EMAIL.send({ to: n.email, from: { email: env.EMAIL_FROM, name: "CENAME" }, subject: `Nuevo encargo #${id} en CENAME`,
        text: `Te hicieron un encargo: ${c.title}\n\nMiralo y aceptalo acá: ${link}\n\nPodés apagar estos avisos en Configuración.`,
        html: `<p>Te hicieron un encargo: <b>${c.title.replace(/[<>&]/g, "")}</b></p><p><a href="${link}">Ver el encargo</a></p><p style="color:#777">Podés apagar estos avisos en Configuración.</p>` });
      mailed = true;
    } catch {}
  }
  return json({ ok: true, push: out.push, mailed });
}
async function notifyEvent(req: Request, env: Env): Promise<Response> {
  const s = await getSession(req, env);
  if (!s?.address) return json({ error: "login" }, 401);
  const b = (await req.json().catch(() => null)) as { id?: number; kind?: string } | null;
  const id = Number(b?.id);
  const kind = String(b?.kind || "");
  if (!Number.isInteger(id) || id <= 0 || !INBOX_KINDS.has(kind) || kind === "commissioned") return json({ error: "bad_request" }, 400);
  const c = await commissionParties(env, id);
  if (!c) return json({ error: "not_found" }, 404);
  if (s.address !== c.artist && s.address !== c.collector) return json({ error: "forbidden" }, 403);
  const to = targetOf(kind, c.artist, c.collector);
  if (s.address === to) return json({ error: "forbidden" }, 403);
  const dedupe = `notified:${CONTRACT_ID}:${id}:${kind}`;
  if (await env.KV.get(dedupe)) return json({ ok: true, already: true });
  await env.KV.put(dedupe, "1", { expirationTtl: 60 * 60 * 24 * 90 });
  const out = await postAlert(env, kind, id, c);
  await mailForEvent(env, kind, id, c).catch(() => {});
  return json(out);
}
async function readInbox(req: Request, env: Env): Promise<Response> {
  const s = await getSession(req, env);
  if (!s?.address) return json({ error: "login" }, 401);
  const box = await getInbox(env, s.address);
  if (req.method === "GET") return json({ items: box.items, unread: box.items.filter((x) => !x.read).length, push: box.subs.length });
  const b = (await req.json().catch(() => null)) as { id?: string; all?: boolean } | null;
  if (b?.all) box.items = box.items.map((x) => ({ ...x, read: true }));
  else if (b?.id) box.items = box.items.map((x) => (x.id === b.id ? { ...x, read: true } : x));
  else return json({ error: "bad_request" }, 400);
  await env.KV.put(`inbox:${s.address}`, JSON.stringify(box));
  return json({ items: box.items, unread: box.items.filter((x) => !x.read).length, push: box.subs.length });
}
async function ownedProfile(env: Env, s: Session | null): Promise<Artist | null> {
  if (!s) return null;
  let slug = s.address ? await slugByAddress(env, s.address) : null;
  if (!slug && s.email) slug = s.email === KATHO.googleEmail ? KATHO_SLUG : await env.KV.get(`email:${s.email}`);
  const prof = slug ? await getProfile(env, slug) : null;
  return prof && canEdit(s, prof) ? prof : null;
}
async function contactEmail(req: Request, env: Env): Promise<Response> {
  const s = await getSession(req, env);
  if (!s?.address) return json({ error: "login" }, 401);
  if (s.kind === "google" && s.email) await setContact(env, s.address, s.email, true, "es", true).catch(() => {});
  if (req.method === "PUT") {
    const b = (await req.json().catch(() => null)) as { email?: string; emailOn?: boolean; lang?: string } | null;
    const email = String(b?.email || "").trim().toLowerCase().slice(0, 200);
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "invalid" }, 400);
    await setContact(env, s.address, email, b?.emailOn !== false && !!email, b?.lang === "en" ? "en" : "es");
  }
  const c = await getContact(env, s.address);
  return json({ email: c?.email || "", emailOn: c ? c.emailOn : false, google: s.kind === "google" });
}
async function notifySettings(req: Request, env: Env): Promise<Response> {
  const s = await getSession(req, env);
  const prof = await ownedProfile(env, s);
  if (!s || !prof || !canEdit(s, prof)) return json({ error: "not_owner" }, 403);
  const n = await getNotif(env, prof.slug);
  if (req.method === "PUT") {
    const b = (await req.json().catch(() => null)) as { email?: string; emailOn?: boolean } | null;
    const email = String(b?.email || "").trim().toLowerCase().slice(0, 200);
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "invalid" }, 400);
    n.email = email; n.emailOn = !!b?.emailOn && !!email;
    await env.KV.put(`notif:${prof.slug}`, JSON.stringify(n));
  }
  const box = s.address ? await getInbox(env, s.address) : { items: [], subs: [] };
  return json({ email: n.email, emailOn: n.emailOn, push: Math.max(n.subs.length, box.subs.length) });
}
async function pushSubscribe(req: Request, env: Env): Promise<Response> {
  const s = await getSession(req, env);
  if (!s?.address) return json({ error: "login" }, 401);
  const b = (await req.json().catch(() => null)) as { endpoint?: string } | null;
  const ep = String(b?.endpoint || "");
  if (!/^https:\/\//.test(ep) || ep.length > 1000) return json({ error: "bad_request" }, 400);
  const box = await getInbox(env, s.address);
  if (!box.subs.some((x) => x.endpoint === ep)) box.subs = [...box.subs, { endpoint: ep }].slice(-10);
  await env.KV.put(`inbox:${s.address}`, JSON.stringify(box));
  const prof = await ownedProfile(env, s);
  if (prof) {
    const n = await getNotif(env, prof.slug);
    if (!n.subs.some((x) => x.endpoint === ep)) n.subs = [...n.subs, { endpoint: ep }].slice(-10);
    await env.KV.put(`notif:${prof.slug}`, JSON.stringify(n));
  }
  return json({ ok: true, push: box.subs.length });
}
async function notifyLatest(req: Request, env: Env): Promise<Response> {
  const s = await getSession(req, env);
  if (s?.address) {
    const box = await getInbox(env, s.address);
    const last = box.items[0];
    if (last) {
      const copy = (PUSH_COPY[last.kind] || PUSH_COPY.commissioned)(last.title, last.commissionId);
      const slug = (last.href.match(/^\/@([^#/]+)/) || [])[1] || "";
      return json({ latest: { id: last.commissionId, title: copy.title, body: copy.body, href: last.href, at: last.at, slug, kind: last.kind } });
    }
  }
  const prof = await ownedProfile(env, s);
  if (!prof) return json({ latest: null });
  return json({ latest: (await getNotif(env, prof.slug)).latest || null });
}

type Entry = { at: number; kind: "note" | "sketch" | "progress" | "registry"; text: string; img?: string; hash?: string };
const KINDS = new Set(["note", "sketch", "progress", "registry"]);
async function commissionParties(env: Env, id: number): Promise<{ artist: string; collector: string; title: string; status: number; work_url: string; created_at: number; total?: number; cert_id?: number } | null> {
  if (isTrustlessId(id)) return trustlessParties(env, id);
  try {
    const server = new rpc.Server(RPC_URL);
    const tx = new TransactionBuilder(new Account("GACCLHPYOUDSE762U3NU2XCPQE27EVNVVS7PQIOSZAUT75ZRJFNW7ZFA", "0"), { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
      .addOperation(new Contract(CONTRACT_ID).call("get", nativeToScVal(id, { type: "u32" }))).setTimeout(30).build();
    const sim = await server.simulateTransaction(tx);
    if (rpc.Api.isSimulationError(sim) || !sim.result) return null;
    const c = scValToNative(sim.result.retval);
    return {
      artist: c.artist, collector: c.collector, title: String(c.title || ""),
      status: Number(c.status ?? -1), work_url: String(c.work_url || ""), created_at: Number(c.created_at || 0), total: Number(c.total || 0) / 1e7, cert_id: Number(c.cert_id || 0),
    };
  } catch { return null; }
}
async function journal(req: Request, env: Env, id: number): Promise<Response> {
  const key = `journal:${CONTRACT_ID}:${id}`;
  const list = ((await env.KV.get(key, "json")) as Entry[] | null) || [];
  if (req.method === "GET") return json({ entries: list });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const sess = await getSession(req, env);
  if (!sess?.address) return json({ error: "login_wallet" }, 401);
  const parties = await commissionParties(env, id);
  if (!parties) return json({ error: "not_found" }, 404);
  if (parties.artist !== sess.address) return json({ error: "not_artist" }, 403);
  const b = (await req.json().catch(() => null)) as Partial<Entry> | null;
  const text = String(b?.text || "").trim().slice(0, 600);
  const kind = String(b?.kind || "note");
  const img = b?.img ? String(b.img) : undefined;
  if (!KINDS.has(kind) || (!text && !img) || (img && !img.startsWith("/media/")) || list.length >= 60) return json({ error: "invalid" }, 400);
  const e: Entry = { at: Date.now(), kind: kind as Entry["kind"], text, ...(img ? { img } : {}), ...(b?.hash ? { hash: String(b.hash).slice(0, 80) } : {}) };
  list.push(e);
  await env.KV.put(key, JSON.stringify(list));
  return json({ entries: list });
}

const whoKey = (s: Session | null) => (s?.address ? `follow:${s.address}` : s?.email ? `follow:${s.email.toLowerCase()}` : null);
async function follows(req: Request, env: Env, slug?: string): Promise<Response> {
  const sess = await getSession(req, env);
  const key = whoKey(sess);
  if (!key) return req.method === "GET" ? json({ slugs: [], session: false }) : json({ error: "login_wallet" }, 401);
  let list = ((await env.KV.get(key, "json")) as string[] | null) || [];
  if (req.method === "POST" && slug) {
    if (!(await getProfile(env, slug))) return json({ error: "not_found" }, 404);
    if (!list.includes(slug)) list = [slug, ...list].slice(0, 200);
    await env.KV.put(key, JSON.stringify(list));
  } else if (req.method === "DELETE" && slug) {
    list = list.filter((x) => x !== slug);
    await env.KV.put(key, JSON.stringify(list));
  }
  const profiles = (await Promise.all(list.map((s) => getProfile(env, s)))).filter(Boolean) as Artist[];
  const visible = await publicProfiles(env, profiles);
  const visibleSlugs = new Set(visible.map((p) => p.slug));
  return json({ slugs: list.filter((s) => visibleSlugs.has(s)), session: true, profiles: visible.map(card) });
}
const card = (p: Artist) => ({ slug: p.slug, name: p.name, avatar: p.avatar, tagline: p.tagline, place: p.place, works: p.works.slice(0, 4), kinds: kindsOf(p), types: p.types.map((t) => ({ id: t.id, name: t.name, medium: t.medium, priceUsdc: t.priceUsdc, ...priceFields(t), color: t.color, royaltyPct: t.royaltyPct, ...(t.img ? { img: t.img } : {}) })) });
const DIRECTORY_MAX = 500;
async function directory(env: Env): Promise<Response> {
  const { results } = await env.DB.prepare(
    "SELECT kv.key, kv.value FROM kv WHERE kv.key >= ? AND kv.key < ? AND (kv.expires_at IS NULL OR kv.expires_at > ?) AND " + PUBLIC_PROFILE_FILTER + " ORDER BY kv.key LIMIT ?",
  ).bind("profile:", "profile:" + "\uFFFF", Math.floor(Date.now() / 1000), DIRECTORY_MAX).all<{ key: string; value: string }>();
  const ps: Artist[] = [];
  for (const row of results || []) {
    try { const p = JSON.parse(row.value) as Artist; if (p) ps.push(p); } catch {}
  }
  if (!ps.some((p) => p.slug === KATHO_SLUG) && !(await env.KV.get("profile:" + KATHO_SLUG))) ps.unshift(KATHO);
  const listed = (await publicProfiles(env, ps)).filter((p) => p.kind !== "collector" && p.types?.length);
  const rate = listed.some((p) => p.types.some((t) => t.priceCurrency === "ARS")) ? (await getRate(env))?.rate : null;
  const cards = listed.map(card);
  if (validRate(rate)) for (const c of cards) c.types = c.types.map((t) => withRate(t, rate));
  return json({ profiles: cards }, 200, { "cache-control": "public, max-age=30" });
}

function okImg(u: string) {
  return !u || /^(https:\/\/|\/media\/|\/katho\/)/.test(u);
}
async function displayName(env: Env, address: string, sess: Session | null): Promise<string> {
  const slug = await slugByAddress(env, address);
  if (slug) {
    const p = await getProfile(env, slug);
    if (p?.name?.trim()) return p.name.trim();
  }
  const label = await env.KV.get(`label:${address}`);
  if (label?.trim()) return label.trim();
  if (sess?.name?.trim()) return sess.name.trim();
  if (sess?.username?.trim()) return sess.username.trim();
  const local = (sess?.email || "").split("@")[0];
  if (local) return local;
  return "Coleccionista";
}
function mapExample(e: (typeof KATHO_EXAMPLES)[number]) {
  return { id: e.id, sample: true, name: e.name, type: e.type, typeEn: e.typeEn, img: e.img, date: e.date, stars: e.stars, text: e.text, textEn: e.textEn };
}
async function reviews(req: Request, env: Env, slug: string): Promise<Response> {
  if (!SLUG_RE.test(slug)) return json({ error: "not_found" }, 404);
  const prof = await getProfile(env, slug);
  if (!prof) return json({ error: "not_found" }, 404);
  const stored = ((await env.KV.get(`reviews:${slug}`, "json")) as StoredReview[] | null) || [];
  const marks = await demoMarks(env, [
    ...stored.flatMap((r) => ["commission:" + r.commissionId, "review:" + slug + ":c:" + r.commissionId]),
    ...(slug === KATHO_SLUG ? KATHO_EXAMPLES.map((e) => "review:" + slug + ":" + e.id) : []),
  ]);
  const examples = (slug === KATHO_SLUG ? KATHO_EXAMPLES : []).filter((e) => !e.sample && !marks.has("review:" + slug + ":" + e.id)).map(mapExample);
  const reals = stored.filter((r) => !marks.has("commission:" + r.commissionId) && !marks.has("review:" + slug + ":c:" + r.commissionId)).map((r) => ({
    id: "c:" + r.commissionId, name: r.name, type: r.type, typeEn: r.type, img: (r.img || "").replace(/^https?:\/\/cename\.lulox\.com\.ar(?=\/|$)/i, "https://cename.com.ar"), date: r.date, stars: r.stars, text: r.text, textEn: r.text, commissionId: r.commissionId,
  }));
  if (req.method === "GET") return json({ items: [...reals, ...examples] });
  if (req.method !== "PUT") return json({ error: "method" }, 405);
  const b = (await req.json().catch(() => null)) as { commissionId?: number; stars?: number; text?: string; address?: string; signature?: string } | null;
  const id = Number(b?.commissionId);
  const stars = Number(b?.stars);
  const text = String(b?.text || "").trim();
  if (!Number.isInteger(id) || id < 1 || !Number.isInteger(stars) || stars < 1 || stars > 5 || text.length < 4 || text.length > 280) return json({ error: "invalid" }, 400);
  const parties = await commissionParties(env, id);
  if (!parties) return json({ error: "not_found" }, 404);
  if (parties.status !== 6) return json({ error: "not_done" }, 403);
  const sess = await getSession(req, env);
  let collector = "";
  if (sess?.address && sess.address === parties.collector) collector = sess.address;
  else if (b?.signature && b.address === parties.collector) {
    const d = await sha256hex(text);
    if (verifySep53(parties.collector, `CENAME review\n${slug}\n${id}\n${stars}\n${d}`, b.signature)) collector = parties.collector;
  }
  if (!collector) return json({ error: "not_collector" }, 403);
  const meta = (await env.KV.get(`cmeta:${CONTRACT_ID}:${id}`, "json")) as { slug?: string } | null;
  if (parties.artist !== prof.address && meta?.slug !== slug) return json({ error: "not_collector" }, 403);
  const name = await displayName(env, collector, sess);
  const date = parties.created_at ? new Date(parties.created_at * 1000).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10);
  const img = okImg(parties.work_url) ? parties.work_url : "";
  const type = String(parties.title || "").split(" · ")[0] || String(parties.title || "Encargo");
  const next: StoredReview = { commissionId: id, stars, text, name, type, date, ...(img ? { img } : {}) };
  const list = stored.filter((r) => r.commissionId !== id);
  list.unshift(next);
  const reviewDemo = req.headers.get("x-cename-demo") === "1" ||
    (await demoMarks(env, ["commission:" + id, "address:" + parties.collector, "address:" + parties.artist])).size > 0;
  if (reviewDemo) await markDemo(env, ["commission:" + id, ...(req.headers.get("x-cename-demo") === "1" ? ["address:" + collector] : [])]);
  await env.KV.put(`reviews:${slug}`, JSON.stringify(list.slice(0, 200)));
  try { await postAlert(env, "review", id, parties); } catch {}
  return json({ ok: true });
}
async function commissionTerms(req: Request, env: Env, id: number): Promise<Response> {
  const key = `cmeta:${CONTRACT_ID}:${id}`;
  if (req.method === "GET") {
    const v = (await env.KV.get(key, "json")) as { slug?: string; hash: string; text?: string; at?: number; shipping?: "none" | "coordinate" } | null;
    return json(v);
  }
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const existing = (await env.KV.get(key, "json")) as { hash: string } | null;
  if (existing?.hash) return json({ ok: true, ...existing });
  const parties = await commissionParties(env, id);
  if (!parties) return json({ error: "not_found" }, 404);
  const b = (await req.json().catch(() => null)) as { hash?: string; text?: string; slug?: string; address?: string; signature?: string; shipping?: string; quoteId?: string } | null;
  const text = String(b?.text || "").slice(0, 8000);
  const hash = String(b?.hash || "").toLowerCase().replace(/[^0-9a-f]/g, "");
  const slug = String(b?.slug || "").toLowerCase();
  if (hash.length !== 64 || (await sha256hex(text)) !== hash) return json({ error: "invalid" }, 400);
  if (slug && !SLUG_RE.test(slug)) return json({ error: "invalid" }, 400);
  const sess = await getSession(req, env);
  let ok = !!(sess?.address && sess.address === parties.collector);
  if (!ok && b?.signature && b.address === parties.collector) {
    ok = verifySep53(parties.collector, `CENAME terms\n${id}\n${hash}`, b.signature);
  }
  if (!ok) return json({ error: "not_collector" }, 403);
  if (b?.quoteId !== undefined) await attachQuote(env, b.quoteId, id, parties);
  const shipping = b?.shipping === "coordinate" || b?.shipping === "none" ? b.shipping : undefined;
  if (req.headers.get("x-cename-demo") === "1") await markDemo(env, ["commission:" + id, "address:" + parties.collector]);
  const rec = { slug, hash, text, at: Date.now(), ...(shipping ? { shipping } : {}) };
  await env.KV.put(key, JSON.stringify(rec));
  return json({ ok: true, hash, slug, ...(shipping ? { shipping } : {}) });
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
function absUrl(origin: string, u: string) {
  if (!u) return `${origin}/katho/dos-monedas.webp`;
  if (/^https?:\/\//i.test(u)) return u.replace(/^https?:\/\/cename\.lulox\.com\.ar(?=\/|$)/i, "https://cename.com.ar");
  return origin + (u.startsWith("/") ? u : `/${u}`);
}
async function profileHtml(req: Request, env: Env, url: URL): Promise<Response> {
  const res = await env.ASSETS.fetch(new Request(new URL("/", url), req));
  const html = await res.text();
  const raw = decodeURIComponent(url.pathname.replace(/^\/@|^\/%40/, "")).split("/")[0].toLowerCase();
  const prof = SLUG_RE.test(raw) ? await getProfile(env, raw) : null;
  if (!prof) return new Response(html, { status: res.status, headers: { "content-type": "text/html; charset=utf-8" } });
  const origin = url.origin;
  const img = absUrl(origin, prof.avatar);
  const route = parseProfileRoute(url.pathname);
  const tab = route?.tab ?? "profile";
  const tabLang = route?.lang ?? "es";
  const title = esc(tab === "profile" ? `${prof.name} · CENAME` : `${profileTabLabel(tab, tabLang)} · ${prof.name} · CENAME`);
  const sectionDesc = tab === "commissions"
    ? (tabLang === "en" ? `Commissions from ${prof.name} on CENAME.` : `Encargos de ${prof.name} en CENAME.`)
    : tab === "donate" ? (tabLang === "en" ? `Support ${prof.name} on CENAME.` : `Donaciones para ${prof.name} en CENAME.`) : "";
  const desc = esc(sectionDesc || ([prof.tagline, prof.place].filter(Boolean).join(" · ") || (prof.bio || "").slice(0, 180)).trim());
  const page = `${origin}${profilePath(prof.slug, tab, tabLang)}`;
  const tags = `<meta property="og:type" content="profile"/>
<meta property="og:site_name" content="CENAME"/>
<meta property="og:title" content="${title}"/>
<meta property="og:description" content="${desc}"/>
<meta property="og:url" content="${page}"/>
<meta property="og:image" content="${esc(img)}"/>
<meta property="og:image:alt" content="${esc(prof.name)}"/>
<meta name="twitter:card" content="summary_large_image"/>
<meta name="twitter:title" content="${title}"/>
<meta name="twitter:description" content="${desc}"/>
<meta name="twitter:image" content="${esc(img)}"/>
`;
  let out = html.replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`);
  out = out.replace(/<meta property="og:[^"]+" content="[^"]*"\s*\/?>/g, "");
  out = out.replace("</head>", `${tags}\n</head>`);
  return new Response(out, { status: 200, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=60" } });
}

const MARKET_TITLE = "Explorar · CENAME";
const MARKET_DESC = "Encargos de distintos artistas de CENAME, por categoría. Cada obra emitida lleva certificado de autoría y las regalías que definió el artista.";
const DIR_TITLE = "Artistas · CENAME";
const DIR_DESC = "Artistas visuales de CENAME. Buscá por nombre o por tipo de obra (retrato, ilustración, pintura, mural…) y encargá con pago por etapas.";
async function directoryHtml(req: Request, env: Env, url: URL, market = false): Promise<Response> {
  const res = await env.ASSETS.fetch(new Request(new URL("/", url), req));
  const origin = url.origin, page = `${origin}${market ? "/explorar" : "/artistas"}`, img = `${origin}/og-cename.jpg`;
  const [title, desc] = market ? [MARKET_TITLE, MARKET_DESC] : [DIR_TITLE, DIR_DESC];
  const tags = `<link rel="canonical" href="${page}"/>
<meta name="description" content="${esc(desc)}"/>
<meta property="og:type" content="website"/>
<meta property="og:site_name" content="CENAME"/>
<meta property="og:title" content="${esc(title)}"/>
<meta property="og:description" content="${esc(desc)}"/>
<meta property="og:url" content="${page}"/>
<meta property="og:image" content="${esc(img)}"/>
<meta name="twitter:card" content="summary_large_image"/>
<meta name="twitter:title" content="${esc(title)}"/>
<meta name="twitter:description" content="${esc(desc)}"/>
<meta name="twitter:image" content="${esc(img)}"/>
`;
  let out = (await res.text()).replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`);
  out = out.replace(/<meta property="og:[^"]+" content="[^"]*"\s*\/?>/g, "").replace(/<meta name="(description|twitter:[^"]+)" content="[^"]*"\s*\/?>/g, "").replace(/<link rel="canonical"[^>]*>/g, "");
  return new Response(out.replace("</head>", `${tags}</head>`), { status: 200, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=60" } });
}

const DONATE_MEMO = "CENAME donacion";
const HASH_RE = /^[a-f0-9]{64}$/i;
const BOARD_TTL = 90;
const BOARD_TOP = 10;

type DonateRec = { from: string; amount: number; hash: string; at: number };
type DonorRow = { rank: number; amount: number; name?: string; slug?: string; address: string; hash: string };

const isPrueba = (s: string) => /prueba/i.test(s) || /^e2e[_-]?/i.test(s);
const money2 = (n: number) => Math.round(n * 100) / 100;
function isE2eJunk(amounts: number[], hasProfile: boolean) {
  if (hasProfile) return false;
  const xs = amounts.map(money2);
  return xs.length <= 2 && xs.includes(1.5) && xs.every((x) => x === 1.5 || x === 3);
}

async function horizonPages(url: string, maxPages = 8): Promise<any[]> {
  const rows: any[] = [];
  let next: string | undefined = url;
  for (let i = 0; i < maxPages && next; i++) {
    const r = await fetch(next);
    if (!r.ok) break;
    const j: any = await r.json();
    const rec = j._embedded?.records || [];
    rows.push(...rec);
    const href = j._links?.next?.href as string | undefined;
    next = rec.length >= 200 && href ? href : undefined;
  }
  return rows;
}

async function scanHorizonDonations(artist: string): Promise<DonateRec[]> {
  const base = `${HORIZON_URL}/accounts/${artist}`;
  const [pays, txs] = await Promise.all([
    horizonPages(`${base}/payments?limit=200&order=desc`),
    horizonPages(`${base}/transactions?limit=200&order=desc`),
  ]);
  const memoOf = new Map<string, string>();
  for (const tx of txs) {
    const hash = String(tx.hash || "");
    if (tx.memo_type === "text" && typeof tx.memo === "string") memoOf.set(hash, tx.memo);
  }
  const out: DonateRec[] = [];
  const seen = new Set<string>();
  for (const op of pays) {
    if (op.type !== "payment" || op.transaction_successful === false) continue;
    if (op.asset_code !== "USDC" || op.asset_issuer !== USDC_ISSUER) continue;
    if (op.to !== artist) continue;
    const hash = String(op.transaction_hash || op.hash || "");
    if (!HASH_RE.test(hash) || seen.has(hash)) continue;
    const memo = memoOf.get(hash);
    if (memo !== DONATE_MEMO) continue;
    const amount = Number(op.amount);
    if (!(amount > 0)) continue;
    seen.add(hash);
    const at = Date.parse(op.created_at || "") || 0;
    out.push({ from: String(op.from), amount, hash, at });
  }
  return out;
}

async function verifyDonationTx(hash: string): Promise<{ rec: DonateRec; artist: string } | null> {
  const tr = await fetch(`${HORIZON_URL}/transactions/${hash}`);
  if (!tr.ok) return null;
  const tx: any = await tr.json();
  if (tx.successful === false) return null;
  if (tx.memo_type !== "text" || tx.memo !== DONATE_MEMO) return null;
  const or_ = await fetch(`${HORIZON_URL}/transactions/${hash}/operations?limit=50`);
  if (!or_.ok) return null;
  const ops = ((await or_.json()) as any)._embedded?.records || [];
  for (const op of ops) {
    if (op.type !== "payment") continue;
    if (op.asset_code !== "USDC" || op.asset_issuer !== USDC_ISSUER) continue;
    const amount = Number(op.amount);
    if (!(amount > 0) || !op.to || !op.from) continue;
    const at = Date.parse(op.created_at || tx.created_at || "") || Date.now();
    return { rec: { from: String(op.from), amount, hash, at }, artist: String(op.to) };
  }
  return null;
}

async function storedDonations(env: Env, artist: string): Promise<DonateRec[]> {
  const listed = await env.KV.list({ prefix: `donate:${artist}:`, limit: 200 });
  const out: DonateRec[] = [];
  for (const k of listed.keys) {
    const v = (await env.KV.get(k.name, "json")) as DonateRec | null;
    if (v && HASH_RE.test(v.hash) && v.from && v.amount > 0) out.push(v);
  }
  return out;
}

async function buildBoard(env: Env, artist: string): Promise<DonorRow[]> {
  const [chain, stored] = await Promise.all([scanHorizonDonations(artist), storedDonations(env, artist)]);
  const byHash = new Map<string, DonateRec>();
  for (const r of [...chain, ...stored]) if (!byHash.has(r.hash)) byHash.set(r.hash, r);
  const byDonor = new Map<string, { amount: number; amounts: number[]; hash: string; at: number }>();
  for (const r of byHash.values()) {
    const cur = byDonor.get(r.from) || { amount: 0, amounts: [], hash: r.hash, at: r.at };
    cur.amount += r.amount;
    cur.amounts.push(r.amount);
    if (r.at >= cur.at) { cur.hash = r.hash; cur.at = r.at; }
    byDonor.set(r.from, cur);
  }
  const rows: DonorRow[] = [];
  for (const [address, g] of byDonor) {
    const slug = (await slugByAddress(env, address)) || undefined;
    const prof = slug ? await getProfile(env, slug) : null;
    const label = (await env.KV.get(`label:${address}`)) || "";
    if (isPrueba(slug || "") || isPrueba(prof?.name || "") || isPrueba(label) || isPrueba(prof?.slug || "")) continue;
    if (isE2eJunk(g.amounts, !!(prof || slug))) continue;
    const name = (prof?.name || label || "").trim() || undefined;
    rows.push({ rank: 0, amount: money2(g.amount), name, slug: prof?.slug || slug, address, hash: g.hash });
  }
  rows.sort((a, b) => b.amount - a.amount || a.address.localeCompare(b.address));
  return rows.slice(0, BOARD_TOP).map((r, i) => ({ ...r, rank: i + 1 }));
}

async function donationBoard(env: Env, slug: string): Promise<Response> {
  if (!SLUG_RE.test(slug)) return json({ error: "not_found" }, 404);
  const prof = await getProfile(env, slug);
  if (!prof) return json({ error: "not_found" }, 404);
  const cacheKey = "donateboard:" + prof.address;
  let board = (await env.KV.get(cacheKey, "json")) as { donors: DonorRow[] } | null;
  if (!board?.donors) {
    board = { donors: await buildBoard(env, prof.address) };
    await env.KV.put(cacheKey, JSON.stringify(board), { expirationTtl: BOARD_TTL });
  }
  const marks = await demoMarks(env, board.donors.flatMap((d) => ["address:" + d.address, d.slug && "profile:" + d.slug]));
  return json({ ...board, donors: board.donors.filter((d) => !marks.has("address:" + d.address) && !(d.slug && marks.has("profile:" + d.slug))) });
}

async function recordDonation(req: Request, env: Env): Promise<Response> {
  const body = (await req.json().catch(() => ({}))) as { hash?: string };
  const hash = (body.hash || "").trim().toLowerCase();
  if (!HASH_RE.test(hash)) return json({ error: "bad_hash" }, 400);
  const verified = await verifyDonationTx(hash);
  if (!verified) return json({ error: "bad_tx" }, 400);
  const { rec, artist } = verified;
  await env.KV.put(`donate:${artist}:${hash}`, JSON.stringify(rec));
  await env.KV.delete(`donateboard:${artist}`);
  return json({ ok: true });
}

const GUEST_DEMO_MESSAGE = (address: string) => "CENAME guest demo" + String.fromCharCode(10) + address;

async function markGuestAddress(env: Env, address: string, already: Set<string>) {
  const keys: string[] = [];
  if (!already.has("address:" + address)) keys.push("address:" + address);
  const slug = await slugByAddress(env, address);
  if (slug && !(await demoMarks(env, ["profile:" + slug])).size) keys.push("profile:" + slug);
  await markDemo(env, keys);
}

async function demoApi(req: Request, env: Env, url: URL): Promise<Response> {
  if (req.method === "GET") {
    const q = url.searchParams;
    const keys: string[] = [];
    const add = (prefix: string, value: string | null | undefined) => {
      if (value && value.length <= 200) keys.push(prefix + value);
    };
    const profile = q.get("profile");
    if (profile && SLUG_RE.test(profile)) {
      add("profile:", profile);
      const prof = await getProfile(env, profile);
      if (prof) {
        add("address:", prof.address);
        if (await isDemoProfile(env, prof)) return json({ isDemo: true });
        const offer = q.get("offer");
        const t = offer ? prof.types?.find((x) => x.id === offer) : null;
        if (t) {
          if (namedDemoItem(t)) return json({ isDemo: true });
          keys.push(offerKey(profile, t));
        }
      }
    }
    for (const field of ["commission", "certificate"]) {
      const id = q.get(field);
      if (id && /^[0-9]{1,10}$/.test(id)) {
        add(field + ":", String(Number(id)));
        if (field === "commission") {
          const rec = (await env.KV.get("tw:c:" + Number(id), "json")) as { artist?: string; collector?: string } | null;
          add("address:", rec?.artist);
          add("address:", rec?.collector);
        }
      }
    }
    for (const address of q.getAll("address").slice(0, 3)) {
      if (StrKey.isValidEd25519PublicKey(address) || StrKey.isValidContract(address)) {
        add("address:", address);
        const slug = await slugByAddress(env, address);
        add("profile:", slug);
      }
    }
    return json({ isDemo: (await demoMarks(env, keys)).size > 0 });
  }
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const b = (await req.json().catch(() => null)) as { guests?: { address?: string; signature?: string }[] } | null;
  if (!b || !Array.isArray(b.guests) || !b.guests.length || b.guests.length > 2) return json({ error: "bad_request" }, 400);
  const addresses: string[] = [];
  for (const g of b.guests) {
    if (!g || typeof g.address !== "string" || typeof g.signature !== "string" || !StrKey.isValidEd25519PublicKey(g.address)) return json({ error: "bad_request" }, 400);
    let ok = false;
    try { ok = verifySep53(g.address, GUEST_DEMO_MESSAGE(g.address), g.signature); } catch {}
    if (!ok) return json({ error: "bad_signature" }, 403);
    addresses.push(g.address);
  }
  const known = await demoMarks(env, addresses.map((a) => "address:" + a));
  if (addresses.some((a) => !known.has("address:" + a))) {
    const sess = await getSession(req, env);
    if (!isBlogAdmin(sess as any) && !(sess?.email && isBlogAdminEmail(sess.email))) {
      const ip = req.headers.get("cf-connecting-ip") || "local";
      const minute = Math.floor(Date.now() / 60_000);
      const row = await env.DB.prepare(
        "INSERT INTO kv (key, value, expires_at, metadata) VALUES (?, '1', ?, NULL) ON CONFLICT(key) DO UPDATE SET value = CAST(kv.value AS INTEGER) + 1 RETURNING value",
      ).bind("rl:demo:" + minute + ":" + ip, (minute + 2) * 60).first<{ value: string }>();
      if (Number(row?.value || 0) > 20) return json({ error: "too_many" }, 429);
    }
  }
  for (const address of addresses) await markGuestAddress(env, address, known);
  return json({ ok: true });
}

async function api(req: Request, env: Env, url: URL): Promise<Response> {
  const p = url.pathname, method = req.method;
  if (p === "/api/demo") return demoApi(req, env, url);
  const rm = p.match(/^\/api\/reviews\/([a-z0-9_]{3,24})$/);
  if (rm) return reviews(req, env, rm[1]);
  if (p === "/api/rate") return rateApi(req, env);
  if (p === "/api/price-quote") return quoteApi(req, env);
  const pm = p.match(/^\/api\/commissions\/(\d+)\/price$/);
  if (pm && method === "GET") return json({ price: await commissionPrice(env, Number(pm[1])) });
  const tm = p.match(/^\/api\/commissions\/(\d+)\/terms$/);
  if (tm) return commissionTerms(req, env, Number(tm[1]));
  if (p === "/api/paymaster") return paymasterApi(req, env, await getSession(req, env), (tx) => badSponsoredCreate(env, tx));
  if (p === "/api/passkey/flag") {
    const on = url.searchParams.get("on") !== "0";
    return json({ passkeys: on || env.PASSKEYS === "on" }, 200, { "set-cookie": `cename_passkeys=${on ? "1" : "0"}; Path=/; Secure; SameSite=Lax; Max-Age=${on ? 86400 : 0}` });
  }
  if (p === "/api/passkey/migrate" && method === "POST") return migratePasskey(req, env);
  if (p.startsWith("/api/passkey/")) {
    const r = await passkeyApi(req, env, p, (sess) => newSession(env, sess), (func) => badPasskeyCreate(env, func));
    if (r) return r;
  }
  if (p.startsWith("/api/gaian/")) return gaianApi(req, env, url, await getSession(req, env));
  if (p.startsWith("/api/blog/")) return (await blogApi(req, env, url, p.startsWith("/api/blog/admin") ? await getSession(req, env) : null)) ?? json({ error: "not_found" }, 404);
  if (p === "/api/faucet" && method === "POST") return faucet(req, env);
  if (p === "/api/follows") return follows(req, env);
  const fm = p.match(/^\/api\/follows\/([a-z0-9_]{3,24})$/);
  if (fm) return follows(req, env, fm[1]);
  if (p === "/api/profiles" && method === "GET") return directory(env);
  const jm = p.match(/^\/api\/journal\/(\d+)$/);
  if (jm) return journal(req, env, Number(jm[1]));
  if (p === "/api/config") return json({
    google: env.GOOGLE_CLIENT_ID || null, embedded: !!env.WALLET_KEY, email: !!(env.EMAIL && env.EMAIL_FROM), vapid: env.VAPID_PUBLIC || null,
    passkeys: passkeysOn(req, env), escrow: { provider: trustlessEnabled(env) ? "trustless" : "own", trustlessCertContract: trustlessConfigured(env) ? env.CERT_CONTRACT_ID : null },
  });
  if (p.startsWith("/api/escrow/tw")) return handleTrustless(req, env, p, {
    sessionAddress: async (r) => (await getSession(r, env))?.address ?? null,
    verifyMessage: (a, m, sig) => { try { return verifySep53(a, m, sig); } catch { return false; } },
    priceOk: (artist, total, bps) => priceMatches(env, artist, total, bps),
    legacyPrice: (artist, total, bps) => legacyPrice(env, artist, total, bps),
  });
  if (p === "/api/notify/commission" && method === "POST") return notifyCommission(req, env, url);
  if (p === "/api/notify/event" && method === "POST") return notifyEvent(req, env);
  if (p === "/api/notify/settings") return notifySettings(req, env);
  if (p === "/api/contact-email") return contactEmail(req, env);
  if (p === "/api/notify/push" && method === "POST") return pushSubscribe(req, env);
  if (p === "/api/notify/latest") return notifyLatest(req, env);
  if (p === "/api/inbox") return readInbox(req, env);

  if (p === "/api/auth/challenge") {
    const address = url.searchParams.get("address") || "";
    if (!StrKey.isValidEd25519PublicKey(address)) return json({ error: "bad_address" }, 400);
    const nonce = rand();
    await env.KV.put(`chal:${nonce}`, address, { expirationTtl: 300 });
    return json({ nonce, message: `CENAME login\n${address}\n${nonce}` });
  }
  if (p === "/api/auth/wallet" && method === "POST") {
    const b = (await req.json().catch(() => null)) as { address?: string; nonce?: string; signature?: string; demo?: boolean } | null;
    if (!b?.address || !b.nonce || !b.signature) return json({ error: "bad_request" }, 400);
    const stored = await env.KV.get(`chal:${b.nonce}`);
    if (!stored || stored !== b.address) return json({ error: "challenge_expired" }, 400);
    let ok = false;
    try { ok = verifySep53(b.address, `CENAME login\n${b.address}\n${b.nonce}`, b.signature); } catch {}
    if (!ok) return json({ error: "bad_signature" }, 403);
    await env.KV.delete(`chal:${b.nonce}`);
    if (b.demo === true) await markGuestAddress(env, b.address, new Set());
    return json({ ok: true, address: b.address }, 200, { "set-cookie": await newSession(env, { kind: "wallet", address: b.address }) });
  }
  if (p === "/api/auth/google" && method === "POST") {
    if (!env.GOOGLE_CLIENT_ID) return json({ error: "google_off" }, 404);
    const b = (await req.json().catch(() => null)) as { credential?: string } | null;
    if (!b?.credential) return json({ error: "bad_request" }, 400);
    const g = await verifyGoogle(b.credential, env.GOOGLE_CLIENT_ID).catch(() => null);
    if (!g) return json({ error: "bad_token" }, 403);
    const email = g.email;
    const w = await walletFor(env, `g:${email}`);
    const name = g.name || email.split("@")[0];
    await rememberLabel(env, w.address, name);
    const moved = (await env.KV.get(`migrated:g:${email}`, "json")) as { to?: string } | null;
    if (moved?.to) return json({ ok: true, email, name, address: moved.to }, 200, { "set-cookie": await newSession(env, { kind: "passkey", email, name, address: moved.to }) });
    return json({ ok: true, email, name, address: w.address }, 200, { "set-cookie": await newSession(env, { kind: "google", email, name, address: w.address }) });
  }
  if (p === "/api/auth/password" && method === "POST") return passwordAuth(req, env);
  if (p === "/api/wallet/sign" && method === "POST") return walletSign(req, env);
  if (p === "/api/auth/logout" && method === "POST") return json({ ok: true }, 200, { "set-cookie": `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0` });
  if (p === "/api/newsletter/status") {
    const sess = await getSession(req, env);
    const email = sess?.email?.trim();
    if (!email) return json({ listed: false, session: Boolean(sess) });
    const secret = env.NEWSLETTER_SITE_SECRET?.trim();
    if (!secret) return json({ listed: false, session: true });
    try {
      return json({ listed: await askOwnListed(secret, email), session: true });
    } catch {
      return json({ listed: false, session: true });
    }
  }
  if (p === "/api/me") {
    const s = await getSession(req, env);
    if (!s) return json({ session: null });
    let slug: string | null = null;
    if (s.address) slug = await slugByAddress(env, s.address);
    if (!slug && s.email && s.email === KATHO.googleEmail) slug = KATHO_SLUG;
    if (!slug && s.email) slug = await env.KV.get(`email:${s.email}`);
    const prof = slug ? await getProfile(env, slug) : null;
    return json({ session: s, blogAdmin: isBlogAdmin(s), profile: prof && canEdit(s, prof) ? { slug: prof.slug, name: prof.name, avatar: prof.avatar } : null });
  }

  let m;
  if ((m = p.match(/^\/api\/profiles\/check\/([a-z0-9_]+)$/))) {
    const slug = m[1];
    const free = SLUG_RE.test(slug) && !RESERVED.has(slug) && !(await getProfile(env, slug));
    return json({ available: free });
  }
  if ((m = p.match(/^\/api\/profiles\/by-address\/(G[A-Z2-7]{55})$/))) {
    const slug = await slugByAddress(env, m[1]);
    const prof = slug ? await getProfile(env, slug) : null;
    if (prof) return json({ slug: prof.slug, name: prof.name });
    const label = await env.KV.get(`label:${m[1]}`);
    return json(label ? { name: label } : null);
  }
  if ((m = p.match(/^\/api\/donations\/([a-z0-9_]{3,24})$/)) && method === "GET") return donationBoard(env, m[1]);
  if (p === "/api/donations" && method === "POST") return recordDonation(req, env);
  if (p === "/api/profiles" && method === "POST") {
    const s = await getSession(req, env);
    if (!s?.address) return json({ error: "login_wallet" }, 401);
    const body = await req.text();
    let prof: Artist | null = null; try { prof = JSON.parse(body); } catch {}
    if (!prof) return json({ error: "bad_request" }, 400);
    const pr = await profileProof(req, env, s, String(prof.slug), body);
    if (!pr.ok) return json({ error: "bad_signature" }, 403);
    prof.address = s.address;
    const priceBad = await normalizedProfileError(env, prof);
    if (priceBad) return priceBad;
    const bad = rejectProfile(prof);
    if (bad) return bad;
    if (RESERVED.has(prof.slug) || (await getProfile(env, prof.slug))) return json({ error: "slug_taken" }, 409);
    if (await slugByAddress(env, s.address)) return json({ error: "has_profile" }, 409);
    await recordProfileDemo(env, prof, req.headers.get("x-cename-demo") === "1");
    delete (prof as APIProfileFields).isDemo;
    await saveOfferPrices(env, prof);
    await env.KV.put(`profile:${prof.slug}`, JSON.stringify(prof));
    await saveTerms(env, prof.slug, prof.terms);
    await env.KV.put(`addr:${s.address}`, prof.slug);
    await rememberLabel(env, s.address, prof.name);
    await env.KV.put(`proof:${prof.slug}`, JSON.stringify(pr.proof));
    return json({ ok: true, slug: prof.slug });
  }
  if ((m = p.match(/^\/api\/profiles\/([a-z0-9_]+)$/))) {
    const slug = m[1];
    const cur = await getProfile(env, slug);
    if (method === "GET") {
      if (!cur) return json({ error: "not_found" }, 404);
      const s = await getSession(req, env);
      const isDemo = await isDemoProfile(env, cur);
      return json({ ...publicProfile(cur), isDemo, canEdit: canEdit(s, cur), googleEmail: canEdit(s, cur) ? cur.googleEmail || "" : undefined });
    }
    if (method === "PUT") {
      if (!cur) return json({ error: "not_found" }, 404);
      const s = await getSession(req, env);
      if (!canEdit(s, cur)) return json({ error: "not_owner" }, 403);
      const body = await req.text();
      let next: Artist | null = null; try { next = JSON.parse(body); } catch {}
      if (!next) { console.warn(`profile rejected slug=${slug} path=body rule=json`); return json({ error: "bad_request" }, 400); }
      const pr = await profileProof(req, env, s!, slug, body);
      if (!pr.ok) return json({ error: "bad_signature" }, 403);
      next.slug = slug;
      next.address = cur.address;
      const priceBad = await normalizedProfileError(env, next);
      if (priceBad) return priceBad;
      const bad = rejectProfile(next, slug);
      if (bad) return bad;
      const was = (cur.googleEmail || "").toLowerCase(), now = (next.googleEmail || "").toLowerCase();
      if (was !== now) {
        if (was) await env.KV.delete(`email:${was}`);
        if (now) await env.KV.put(`email:${now}`, slug);
      }
      await recordProfileDemo(env, next, req.headers.get("x-cename-demo") === "1");
      delete (next as APIProfileFields).isDemo;
      await saveOfferPrices(env, next);
      await env.KV.put(`profile:${slug}`, JSON.stringify(next));
      await saveTerms(env, slug, next.terms);
      await env.KV.put(`proof:${slug}`, JSON.stringify(pr.proof));
      await rememberLabel(env, cur.address, next.name);
      if (slug !== KATHO_SLUG) await env.KV.put(`addr:${cur.address}`, slug);
      return json({ ok: true });
    }
  }

  if (p === "/api/upload/original" && method === "POST") {
    const s = await getSession(req, env);
    if (!s) return json({ error: "login" }, 401);
    const len = Number(req.headers.get("content-length") || 0);
    if (len > ORIGINAL_MAX_BYTES) return json({ error: "too_big", limit: ORIGINAL_MAX_BYTES }, 413);
    const body = await req.arrayBuffer();
    const who = (s.address || s.email || "x").replace(/[^a-zA-Z0-9]/g, "").slice(0, 12).toLowerCase();
    let name = ""; try { name = decodeURIComponent(req.headers.get("x-file-name") || ""); } catch { }
    const r = await storeOriginal(env as StorageEnv, who, body, req.headers.get("x-sha256") || "", name, req.headers.get("x-preview-url") || "");
    return json(r.body, r.status);
  }
  if (p === "/api/storage/finals" && method === "POST") {
    const s = await getSession(req, env);
    if (!s) return json({ error: "login" }, 401);
    const b: any = await req.json().catch(() => ({}));
    const id = Number(b.id), url = String(b.url || "").slice(0, 500), hash = String(b.hash || "").slice(0, 128);
    if (!Number.isInteger(id) || id <= 0 || !url) return json({ error: "bad_request" }, 400);
    try {
      if (isTrustlessId(id)) {
        const { resolveDelivery } = await import("./storage");
        return json(await resolveDelivery(env as StorageEnv, url, hash));
      }
      return json(await prepareOwnFinals(env as StorageEnv, id, url, hash));
    } catch (e) {
      if (String((e as Error).message) === "hash_mismatch") return json({ error: "hash_mismatch" }, 400);
      throw e;
    }
  }
  if (p === "/api/storage/settled" && method === "POST") {
    const b: any = await req.json().catch(() => ({}));
    const id = Number(b.id);
    if (Number.isInteger(id) && id > 0 && !isTrustlessId(id)) await settleOwnCertificate(env as StorageEnv, id).catch(() => {});
    return json({ ok: true });
  }
  {
    const m = p.match(/^\/api\/storage\/certificate\/(C[A-Z2-7]{55})\/(\d+)$/);
    if (m && method === "GET") {
      const r = await certificateStorage(env as StorageEnv, m[1], Number(m[2]));
      return r ? json(r) : json({ error: "not_found" }, 404);
    }
  }
  if (p === "/api/storage/preview" && method === "GET") {
    const r = await ipfsPreview(env as StorageEnv, url.searchParams.get("cid") || "");
    return r ? json(r) : json({ error: "not_found" }, 404);
  }
  if (p === "/api/upload" && method === "POST") {
    const s = await getSession(req, env);
    if (!s) return json({ error: "login" }, 401);
    const type = req.headers.get("content-type") || "";
    if (!IMAGE_TYPES.test(type)) { console.warn(`upload rejected type=${type.slice(0, 40)}`); return json({ error: "bad_type" }, 400); }
    const body = await req.arrayBuffer();
    if (body.byteLength > LIMITS.imageBytes) { console.warn(`upload rejected size=${body.byteLength}`); return json({ error: "too_big", limit: LIMITS.imageBytes }, 413); }
    const who = (s.address || s.email || "x").replace(/[^a-zA-Z0-9]/g, "").slice(0, 12).toLowerCase();
    const key = `u/${who}/${rand().slice(0, 16)}.${type.split("/")[1]}`;
    await env.MEDIA.put(key, body, { httpMetadata: { contentType: type, cacheControl: "public, max-age=31536000, immutable" } });
    return json({ url: `/media/${key}` });
  }
  return json({ error: "not_found" }, 404);
}

function mediaKey(pathname: string): string | null {
  let key = pathname.slice("/media/".length);
  try { key = decodeURIComponent(key); } catch { return null; }
  if (!key || key.includes("..") || key.startsWith("/") || key.includes("\\") || key.includes("\0")) return null;
  return key;
}
function parseBytesRange(header: string | null, size: number): { start: number; end: number } | "invalid" | null {
  if (!header) return null;
  const m = /^bytes=(\d*)-(\d*)$/i.exec(header.trim());
  if (!m) return "invalid";
  const a = m[1], b = m[2];
  if (a === "" && b === "") return "invalid";
  if (a === "") {
    const suffix = Number(b);
    if (!Number.isFinite(suffix) || suffix <= 0) return "invalid";
    return { start: Math.max(0, size - suffix), end: size - 1 };
  }
  const start = Number(a);
  const end = b === "" ? size - 1 : Number(b);
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= size || end < start) return "invalid";
  return { start, end: Math.min(end, size - 1) };
}
async function serveMedia(req: Request, env: Env, pathname: string): Promise<Response> {
  const key = mediaKey(pathname);
  if (!key) return new Response("Not found", { status: 404 });
  const head = await env.MEDIA.head(key);
  if (!head) return new Response("Not found", { status: 404 });
  const type = head.httpMetadata?.contentType || "application/octet-stream";
  const size = head.size;
  const cache = type.startsWith("video/") ? "public, max-age=86400" : (head.httpMetadata?.cacheControl || "public, max-age=31536000, immutable");
  const headers = new Headers({
    "content-type": type,
    "accept-ranges": "bytes",
    "cache-control": cache,
  });
  if (head.httpEtag) headers.set("etag", head.httpEtag);
  const ranged = parseBytesRange(req.headers.get("Range"), size);
  if (ranged === "invalid") {
    headers.set("content-range", `bytes */${size}`);
    return new Response(null, { status: 416, headers });
  }
  if (req.method === "HEAD" && !ranged) {
    headers.set("content-length", String(size));
    return new Response(null, { status: 200, headers });
  }
  if (ranged) {
    const length = ranged.end - ranged.start + 1;
    const obj = await env.MEDIA.get(key, { range: { offset: ranged.start, length } });
    if (!obj) return new Response("Not found", { status: 404 });
    headers.set("content-range", `bytes ${ranged.start}-${ranged.end}/${size}`);
    headers.set("content-length", String(length));
    if (req.method === "HEAD") return new Response(null, { status: 206, headers });
    return new Response(obj.body, { status: 206, headers });
  }
  const obj = await env.MEDIA.get(key);
  if (!obj) return new Response("Not found", { status: 404 });
  headers.set("content-length", String(size));
  return new Response(obj.body, { status: 200, headers });
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const e = bindKV(env);
    const url = new URL(req.url);
    if (url.hostname === "www.cename.com.ar") { url.hostname = "cename.com.ar"; return Response.redirect(url.toString(), 301); }
    if (url.pathname === "/llms.txt") return serveLlms(req);
    if (url.pathname === "/mcp" || url.pathname === "/mcp/") return handleMcp(req, e, {
      getProfile: (slug) => getProfile(e, slug),
      slugByAddress: (address) => slugByAddress(e, address),
      exempt: async (r) => isBlogAdmin(await getSession(r, e) as any),
    });
    if (url.pathname.startsWith("/api/")) return api(req, e, url);
    if (url.pathname.startsWith("/media/")) return serveMedia(req, e, url.pathname);
    if (url.pathname.startsWith("/@") || url.pathname.startsWith("/%40")) return profileHtml(req, e, url);
    if (/^\/(artistas|artists)\/?$/.test(url.pathname)) return directoryHtml(req, e, url);
    {
      const p = url.pathname.replace(/\/$/, "");
      const legacy: Record<string, string> = { "/terminos": "terminos", "/terms": "terminos", "/tokenizacion": "tokenizacion", "/disputas": "disputas", "/disputes": "disputas" };
      if (legacy[p]) { const lq = new URLSearchParams(url.search); lq.set("desde", legacy[p]); return Response.redirect(url.origin + "/legal?" + lq.toString(), 301); }
    }
    if (/^\/(mercado|marketplace)\/?$/.test(url.pathname)) {
      const artists = url.searchParams.get("ver") === "artistas" || url.searchParams.get("view") === "artists";
      const q = new URLSearchParams(url.search); q.delete("ver"); q.delete("view");
      const qs = q.toString();
      return Response.redirect(url.origin + (artists ? "/artistas" : "/explorar") + (qs ? "?" + qs : ""), 302);
    }
    if (/^\/(explorar|explore)\/?$/.test(url.pathname)) return directoryHtml(req, e, url, true);
    if (url.pathname === "/blog" || url.pathname.startsWith("/blog/")) return blogHtml(e, url, async () => (await e.ASSETS.fetch(new Request(new URL("/", url), req))).text());
    const res = await e.ASSETS.fetch(req);
    const base = baseUrl(env);
    if (url.pathname === "/" && url.origin !== base && KNOWN_HOSTS.has(url.host) && (res.headers.get("content-type") || "").includes("text/html")) {
      const h = new Headers(res.headers); h.delete("content-length"); h.delete("etag");
      return new Response((await res.text()).split(base).join(url.origin), { status: res.status, headers: h });
    }
    return res;
  },
  async scheduled(_event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(bindKV(env).KV.purgeExpired());
  },
};
