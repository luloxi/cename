// Cloudflare Worker: serves the app plus a small API.
// - TESTNET-ONLY USDC faucet for demo accounts
// - Artist profiles (KV), wallet login (signed challenge, SEP-53 style) with a cookie session
// - Optional Google sign-in (ID token) when GOOGLE_CLIENT_ID is set
// - Image uploads to R2, served from /media/*
import { Asset, Horizon, Keypair, Networks, Operation, StrKey, TransactionBuilder, hash } from "@stellar/stellar-sdk";
import { KATHO, KATHO_SLUG, RESERVED, SLUG_RE, validateProfile, type Artist } from "../src/artist";

interface Env { ASSETS: Fetcher; FAUCET_SECRET: string; KV: KVNamespace; MEDIA: R2Bucket; GOOGLE_CLIENT_ID?: string; }
type Session = { address?: string; email?: string };

const USDC = new Asset("USDC", "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5");
const json = (d: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(d), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...headers } });
const COOKIE = "cename_sess";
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
  if (v) return v;
  return slug === KATHO_SLUG ? KATHO : null;
}
async function slugByAddress(env: Env, address: string) {
  if (address === KATHO.address && !(await env.KV.get(`profile:${KATHO_SLUG}`))) return KATHO_SLUG;
  return env.KV.get(`addr:${address}`);
}
const canEdit = (s: Session | null, p: Artist) => !!s && ((!!s.address && s.address === p.address) || (!!s.email && !!p.googleEmail && s.email.toLowerCase() === p.googleEmail.toLowerCase()));
const publicProfile = (p: Artist) => { const { googleEmail, ...rest } = p; return { ...rest, hasGoogle: !!googleEmail }; };

async function faucet(req: Request, env: Env) {
  const { address } = (await req.json().catch(() => ({}))) as { address?: string };
  if (!address || !StrKey.isValidEd25519PublicKey(address)) return json({ error: "bad_address" }, 400);
  const server = new Horizon.Server("https://horizon-testnet.stellar.org");
  let dest;
  try { dest = await server.loadAccount(address); } catch { return json({ error: "no_account" }, 400); }
  const line = dest.balances.find((b: any) => b.asset_code === "USDC" && b.asset_issuer === USDC.issuer) as any;
  if (!line) return json({ error: "no_trustline" }, 400);
  if (Number(line.balance) >= 50) return json({ error: "enough" }, 400);
  const kp = Keypair.fromSecret(env.FAUCET_SECRET);
  for (let i = 0; i < 4; i++) {
    try {
      const src = await server.loadAccount(kp.publicKey());
      const tx = new TransactionBuilder(src, { fee: "1000", networkPassphrase: Networks.TESTNET })
        .addOperation(Operation.payment({ destination: address, asset: USDC, amount: "20" })).setTimeout(60).build();
      tx.sign(kp);
      const r = await server.submitTransaction(tx); return json({ hash: r.hash });
    } catch { await new Promise((r) => setTimeout(r, 800 + Math.random() * 1500)); }
  }
  return json({ error: "faucet_failed" }, 502);
}

async function api(req: Request, env: Env, url: URL): Promise<Response> {
  const p = url.pathname, method = req.method;
  if (p === "/api/faucet" && method === "POST") return faucet(req, env);
  if (p === "/api/config") return json({ google: env.GOOGLE_CLIENT_ID || null });

  // ---- auth ----
  if (p === "/api/auth/challenge") {
    const address = url.searchParams.get("address") || "";
    if (!StrKey.isValidEd25519PublicKey(address)) return json({ error: "bad_address" }, 400);
    const nonce = rand();
    await env.KV.put(`chal:${nonce}`, address, { expirationTtl: 300 });
    return json({ nonce, message: `CENAME login\n${address}\n${nonce}` });
  }
  if (p === "/api/auth/wallet" && method === "POST") {
    const b = (await req.json().catch(() => null)) as { address?: string; nonce?: string; signature?: string } | null;
    if (!b?.address || !b.nonce || !b.signature) return json({ error: "bad_request" }, 400);
    const stored = await env.KV.get(`chal:${b.nonce}`);
    if (!stored || stored !== b.address) return json({ error: "challenge_expired" }, 400);
    let ok = false;
    try { ok = verifySep53(b.address, `CENAME login\n${b.address}\n${b.nonce}`, b.signature); } catch {}
    if (!ok) return json({ error: "bad_signature" }, 403);
    await env.KV.delete(`chal:${b.nonce}`);
    return json({ ok: true, address: b.address }, 200, { "set-cookie": await newSession(env, { address: b.address }) });
  }
  if (p === "/api/auth/google" && method === "POST") {
    if (!env.GOOGLE_CLIENT_ID) return json({ error: "google_off" }, 404);
    const b = (await req.json().catch(() => null)) as { credential?: string } | null;
    if (!b?.credential) return json({ error: "bad_request" }, 400);
    const r = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(b.credential)}`);
    const t = (await r.json().catch(() => ({}))) as any;
    if (!r.ok || t.aud !== env.GOOGLE_CLIENT_ID || String(t.email_verified) !== "true" || !t.email) return json({ error: "bad_token" }, 403);
    return json({ ok: true, email: t.email }, 200, { "set-cookie": await newSession(env, { email: String(t.email).toLowerCase() }) });
  }
  if (p === "/api/auth/logout" && method === "POST") return json({ ok: true }, 200, { "set-cookie": `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0` });
  if (p === "/api/me") {
    const s = await getSession(req, env);
    if (!s) return json({ session: null });
    let slug: string | null = null;
    if (s.address) slug = await slugByAddress(env, s.address);
    if (!slug && s.email && s.email === KATHO.googleEmail) slug = KATHO_SLUG;
    if (!slug && s.email) slug = await env.KV.get(`email:${s.email}`);
    const prof = slug ? await getProfile(env, slug) : null;
    return json({ session: s, profile: prof && canEdit(s, prof) ? { slug: prof.slug, name: prof.name, avatar: prof.avatar } : null });
  }

  // ---- profiles ----
  let m;
  if ((m = p.match(/^\/api\/profiles\/check\/([a-z0-9_]+)$/))) {
    const slug = m[1];
    const free = SLUG_RE.test(slug) && !RESERVED.has(slug) && !(await getProfile(env, slug));
    return json({ available: free });
  }
  if ((m = p.match(/^\/api\/profiles\/by-address\/(G[A-Z2-7]{55})$/))) {
    const slug = await slugByAddress(env, m[1]);
    const prof = slug ? await getProfile(env, slug) : null;
    return json(prof ? { slug: prof.slug, name: prof.name } : null);
  }
  if (p === "/api/profiles" && method === "POST") {
    const s = await getSession(req, env);
    if (!s?.address) return json({ error: "login_wallet" }, 401);
    const prof = (await req.json().catch(() => null)) as Artist | null;
    if (!prof) return json({ error: "bad_request" }, 400);
    prof.address = s.address;
    const err = validateProfile(prof);
    if (err) return json({ error: `invalid_${err}` }, 400);
    if (RESERVED.has(prof.slug) || (await getProfile(env, prof.slug))) return json({ error: "slug_taken" }, 409);
    if (await slugByAddress(env, s.address)) return json({ error: "has_profile" }, 409);
    await env.KV.put(`profile:${prof.slug}`, JSON.stringify(prof));
    await env.KV.put(`addr:${s.address}`, prof.slug);
    return json({ ok: true, slug: prof.slug });
  }
  if ((m = p.match(/^\/api\/profiles\/([a-z0-9_]+)$/))) {
    const slug = m[1];
    const cur = await getProfile(env, slug);
    if (method === "GET") {
      if (!cur) return json({ error: "not_found" }, 404);
      const s = await getSession(req, env);
      return json({ ...publicProfile(cur), canEdit: canEdit(s, cur), googleEmail: canEdit(s, cur) ? cur.googleEmail || "" : undefined });
    }
    if (method === "PUT") {
      if (!cur) return json({ error: "not_found" }, 404);
      const s = await getSession(req, env);
      if (!canEdit(s, cur)) return json({ error: "not_owner" }, 403);
      const next = (await req.json().catch(() => null)) as Artist | null;
      if (!next) return json({ error: "bad_request" }, 400);
      next.slug = slug;
      next.address = cur.address; // payout wallet changes are not allowed from the UI
      const err = validateProfile(next);
      if (err) return json({ error: `invalid_${err}` }, 400);
      if (cur.googleEmail) await env.KV.delete(`email:${cur.googleEmail.toLowerCase()}`);
      if (next.googleEmail) await env.KV.put(`email:${next.googleEmail.toLowerCase()}`, slug);
      await env.KV.put(`profile:${slug}`, JSON.stringify(next));
      if (slug !== KATHO_SLUG) await env.KV.put(`addr:${cur.address}`, slug);
      return json({ ok: true });
    }
  }

  // ---- uploads ----
  if (p === "/api/upload" && method === "POST") {
    const s = await getSession(req, env);
    if (!s) return json({ error: "login" }, 401);
    const type = req.headers.get("content-type") || "";
    if (!/^image\/(webp|png|jpeg|gif)$/.test(type)) return json({ error: "bad_type" }, 400);
    const body = await req.arrayBuffer();
    if (body.byteLength > 3 * 1024 * 1024) return json({ error: "too_big" }, 413);
    const who = (s.address || s.email || "x").replace(/[^a-zA-Z0-9]/g, "").slice(0, 12).toLowerCase();
    const key = `u/${who}/${rand().slice(0, 16)}.${type.split("/")[1]}`;
    await env.MEDIA.put(key, body, { httpMetadata: { contentType: type, cacheControl: "public, max-age=31536000, immutable" } });
    return json({ url: `/media/${key}` });
  }
  return json({ error: "not_found" }, 404);
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname.startsWith("/api/")) return api(req, env, url);
    if (url.pathname.startsWith("/media/")) {
      const obj = await env.MEDIA.get(url.pathname.slice(7));
      if (!obj) return new Response("Not found", { status: 404 });
      return new Response(obj.body, { headers: { "content-type": obj.httpMetadata?.contentType || "application/octet-stream", "cache-control": "public, max-age=31536000, immutable" } });
    }
    // Profile pages (/@slug) are SPA routes: serve the app shell directly so the URL keeps its "@".
    if (url.pathname.startsWith("/@") || url.pathname.startsWith("/%40")) return env.ASSETS.fetch(new Request(new URL("/", url), req));
    return env.ASSETS.fetch(req);
  },
};
