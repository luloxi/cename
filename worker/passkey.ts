import { Account, Address, Contract, Keypair, Operation, StrKey, TransactionBuilder, Networks, nativeToScVal, rpc, scValToNative, xdr } from "@stellar/stellar-sdk";
import { sponsorKey } from "./paymaster";

// Passkey login on OpenZeppelin smart accounts (testnet). Everything here is off unless PASSKEYS === "on",
// or the request carries the test cookie set by ?passkeys=1.
export interface PasskeyEnv {
  KV: { get(k: string, t?: "json"): Promise<any>; put(k: string, v: string, o?: { expirationTtl?: number }): Promise<void>; delete(k: string): Promise<void> };
  PASSKEYS?: string;
}

export const RPC_URL = "https://soroban-testnet.stellar.org";
export const ACCOUNT_WASM = "c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1";
export const WEBAUTHN_VERIFIER = "CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F";
const RELAYER = "https://smart-account-relayer-proxy.sdf-ecosystem.workers.dev/";
const RP_IDS = new Set(["cename.com.ar", "localhost"]);
const ORIGINS = new Set(["https://cename.com.ar", "https://www.cename.com.ar"]);

const json = (d: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(d), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...headers } });

export function passkeysOn(req: Request, env: PasskeyEnv): boolean {
  if (env.PASSKEYS === "on") return true;
  return /(?:^|;\s*)cename_passkeys=1(?:;|$)/.test(req.headers.get("cookie") || "");
}

const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha256 = async (b: Uint8Array | string): Promise<Uint8Array<ArrayBuffer>> => new Uint8Array(await crypto.subtle.digest("SHA-256", typeof b === "string" ? new TextEncoder().encode(b) : (b as BufferSource)));
function b64urlDecode(s: string): Uint8Array<ArrayBuffer> {
  const t = s.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(t + "=".repeat((4 - (t.length % 4)) % 4)), (c) => c.charCodeAt(0));
}
const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** DER ECDSA signature to raw r||s (64 bytes) for WebCrypto. */
export function derToRaw(der: Uint8Array): Uint8Array<ArrayBuffer> {
  let i = 0;
  if (der[i++] !== 0x30) throw new Error("der");
  let len = der[i++];
  if (len & 0x80) i += len & 0x7f;
  const readInt = () => {
    if (der[i++] !== 0x02) throw new Error("der");
    const l = der[i++];
    let v = der.slice(i, i + l);
    i += l;
    while (v.length > 32 && v[0] === 0) v = v.slice(1);
    if (v.length > 32) throw new Error("der");
    const out = new Uint8Array(32);
    out.set(v, 32 - v.length);
    return out;
  };
  const r = readInt(), s = readInt();
  const raw = new Uint8Array(64);
  raw.set(r, 0); raw.set(s, 32);
  return raw;
}

export type SmartSigner = { publicKey: Uint8Array; credentialId: Uint8Array };

/** Reads rule 0 of a smart account and returns its WebAuthn signer, if the contract is an accepted smart account build. */
export async function readSmartSigner(contractId: string): Promise<SmartSigner | null> {
  if (!StrKey.isValidContract(contractId)) return null;
  const server = new rpc.Server(RPC_URL);
  const inst = await server.getLedgerEntries(new Contract(contractId).getFootprint());
  const val: any = inst.entries?.[0]?.val;
  const exe = val?.contract_data?.val?.contract_instance?.executable ?? val?.contractData?.val?.instance?.executable;
  const wasm = typeof exe?.wasm === "string" ? exe.wasm : exe?.wasmHash ? Buffer.from(exe.wasmHash.toBytes ? exe.wasmHash.toBytes() : exe.wasmHash).toString("hex") : null;
  if (wasm !== ACCOUNT_WASM) return null;
  const src = new Account(Keypair.random().publicKey(), "0");
  const tx = new TransactionBuilder(src, { fee: "100", networkPassphrase: Networks.TESTNET })
    .addOperation(new Contract(contractId).call("get_context_rule", nativeToScVal(0, { type: "u32" }))).setTimeout(30).build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim) || !sim.result) return null;
  const rule = scValToNative(sim.result.retval) as { signers?: unknown[] };
  for (const s of rule.signers || []) {
    if (!Array.isArray(s) || s[0] !== "External" || s[1] !== WEBAUTHN_VERIFIER) continue;
    const kd = s[2] instanceof Uint8Array ? s[2] : new Uint8Array(s[2] as ArrayBuffer);
    if (kd.length < 65 || kd[0] !== 0x04) continue;
    return { publicKey: kd.slice(0, 65), credentialId: kd.slice(65) };
  }
  return null;
}

export async function verifyAssertion(a: { credentialId: string; clientDataJSON: string; authenticatorData: string; signature: string }, nonce: string, signer: SmartSigner): Promise<string | null> {
  let client: any;
  const cdj = b64urlDecode(a.clientDataJSON);
  try { client = JSON.parse(new TextDecoder().decode(cdj)); } catch { return "client_data"; }
  if (client.type !== "webauthn.get") return "type";
  if (client.challenge !== nonce) return "challenge";
  const origin = String(client.origin || "");
  if (!ORIGINS.has(origin) && !/^http:\/\/localhost(:\d+)?$/.test(origin)) return "origin";
  const ad = b64urlDecode(a.authenticatorData);
  if (ad.length < 37) return "auth_data";
  const rp = hex(ad.slice(0, 32));
  let rpOk = false;
  for (const id of RP_IDS) if (hex(await sha256(id)) === rp) rpOk = true;
  if (!rpOk) return "rp";
  if ((ad[32] & 0x01) === 0 || (ad[32] & 0x04) === 0) return "user";
  if (b64url(b64urlDecode(a.credentialId)) !== b64url(signer.credentialId)) return "credential";
  const key = await crypto.subtle.importKey("raw", new Uint8Array(signer.publicKey), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  const signed = new Uint8Array(ad.length + 32);
  signed.set(ad, 0); signed.set(await sha256(cdj), ad.length);
  let raw: Uint8Array;
  try { raw = derToRaw(b64urlDecode(a.signature)); } catch { return "signature"; }
  const ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, raw as BufferSource, new Uint8Array(signed));
  return ok ? null : "signature";
}

async function throttled(req: Request, env: PasskeyEnv, bucket: string, max: number): Promise<boolean> {
  const ip = req.headers.get("cf-connecting-ip") || "x";
  const k = `rl:pk:${bucket}:${ip}`;
  const n = Number((await env.KV.get(k)) || 0);
  if (n >= max) return true;
  await env.KV.put(k, String(n + 1), { expirationTtl: 600 });
  return false;
}

const rand = () => b64url(crypto.getRandomValues(new Uint8Array(32)));

export async function passkeyApi(req: Request, env: PasskeyEnv, p: string, newSession: (s: any) => Promise<string>, badPrice?: (func: string) => Promise<boolean>): Promise<Response | null> {
  if (!p.startsWith("/api/passkey/")) return null;
  if (!passkeysOn(req, env)) return json({ error: "passkeys_off" }, 404);
  const method = req.method;
  if (p === "/api/passkey/challenge" && method === "POST") {
    if (await throttled(req, env, "chal", 60)) return json({ error: "too_many" }, 429);
    const nonce = rand();
    await env.KV.put(`pkchal:${nonce}`, "1", { expirationTtl: 300 });
    return json({ nonce });
  }
  if (p === "/api/passkey/login" && method === "POST") {
    if (await throttled(req, env, "login", 40)) return json({ error: "too_many" }, 429);
    const b = (await req.json().catch(() => null)) as any;
    if (!b?.contractId || !b?.nonce || !b?.clientDataJSON || !b?.authenticatorData || !b?.signature || !b?.credentialId) return json({ error: "bad_request" }, 400);
    if ((await env.KV.get(`pkchal:${b.nonce}`)) !== "1") return json({ error: "challenge_expired" }, 400);
    const signer = await readSmartSigner(String(b.contractId)).catch(() => null);
    if (!signer) return json({ error: "not_smart_account" }, 400);
    const bad = await verifyAssertion(b, String(b.nonce), signer);
    if (bad) return json({ error: "bad_signature", why: bad }, 403);
    await env.KV.delete(`pkchal:${b.nonce}`);
    return json({ ok: true, address: b.contractId }, 200, { "set-cookie": await newSession({ kind: "passkey", address: b.contractId }) });
  }
  if (p === "/api/passkey/relay" && method === "POST") {
    if (await throttled(req, env, "relay", 120)) return json({ error: "too_many" }, 429);
    const text = await req.text();
    if (text.length > 60_000) return json({ error: "bad_request" }, 400);
    // Server-side forward: the public proxy only allows its demo origin from browsers, and it holds the Channels key.
    let body: any = null;
    try { body = JSON.parse(text); } catch { return json({ error: "bad_request" }, 400); }
    if (typeof body?.func !== "string" || !Array.isArray(body?.auth)) return json({ error: "bad_request" }, 400);
    if (badPrice && await badPrice(body.func)) return json({ error: "bad_price" }, 400);
    const r = await fetch(RELAYER, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ func: body.func, auth: body.auth.map(String) }) });
    const t = await r.text();
    let ok = false;
    try { const j = JSON.parse(t); ok = r.ok && !!j?.data?.hash; } catch {}
    if (ok) return new Response(t, { status: 200, headers: { "content-type": "application/json", "cache-control": "no-store" } });
    // The public relayer only sponsors smart account calls and token transfers. Other calls authorized by the
    // passkey (escrow, certificates) go out with the CENAME sponsor as transaction source, which pays the fee only.
    const fb = await sponsorSubmit(env as any, body.func, body.auth.map(String));
    if (fb.status !== "SUCCESS") return json({ success: false, error: fb.status, relayer: t.slice(0, 200) }, 502);
    return json({ success: true, data: { hash: fb.hash, status: "confirmed" } });
  }
  return json({ error: "not_found" }, 404);
}

export { xdr, Address };

/** Sends func+auth to the OpenZeppelin relayer proxy. Returns the hash when confirmed, null otherwise. */
export async function relaySmart(func: string, auth: string[]): Promise<string | null> {
  const r = await fetch(RELAYER, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ func, auth }) });
  const j: any = await r.json().catch(() => null);
  if (!r.ok || !j?.data?.hash) return null;
  const server = new rpc.Server(RPC_URL);
  for (let i = 0; i < 30; i++) {
    const t = await server.getTransaction(j.data.hash);
    if (t.status === "SUCCESS") return j.data.hash;
    if (t.status === "FAILED") return null;
    await new Promise((res) => setTimeout(res, 1000));
  }
  return null;
}

/** Sponsor account as source, paying only the fee. Authorization stays with the signed auth entries. */
export async function sponsorSubmit(env: { FAUCET_SECRET?: string }, funcB64: string, authB64: string[]): Promise<{ hash: string; status: string }> {
  const sponsor = sponsorKey(env as any);
  if (!sponsor) return { hash: "", status: "no_sponsor" };
  const server = new rpc.Server(RPC_URL);
  try {
    const acc = await server.getAccount(sponsor.publicKey());
    const tx = new TransactionBuilder(acc, { fee: "1000000", networkPassphrase: Networks.TESTNET })
      .addOperation(Operation.invokeHostFunction({ func: xdr.HostFunction.fromXDR(funcB64, "base64"), auth: authB64.map((a) => xdr.SorobanAuthorizationEntry.fromXDR(a, "base64")) }))
      .setTimeout(120).build();
    const sim = await server.simulateTransaction(tx);
    if (rpc.Api.isSimulationError(sim)) return { hash: "", status: "simulation_failed" };
    const prepared = rpc.assembleTransaction(tx, sim).build();
    prepared.sign(sponsor);
    const sent = await server.sendTransaction(prepared);
    if (sent.status === "ERROR") return { hash: sent.hash, status: "ERROR" };
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 1000));
      const g = await server.getTransaction(sent.hash);
      if (g.status !== "NOT_FOUND") return { hash: sent.hash, status: g.status };
    }
    return { hash: sent.hash, status: "PENDING" };
  } catch (e) {
    return { hash: "", status: String((e as Error)?.message || e).slice(0, 120) };
  }
}

const NATIVE_SAC = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";

async function sacBal(server: rpc.Server, token: string, a: string): Promise<bigint> {
  const tx = new TransactionBuilder(new Account(Keypair.random().publicKey(), "0"), { fee: "100", networkPassphrase: Networks.TESTNET })
    .addOperation(new Contract(token).call("balance", new Address(a).toScVal())).setTimeout(30).build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim) || !sim.result) return 0n;
  return BigInt(scValToNative(sim.result.retval));
}

async function submitSigned(server: rpc.Server, tx: any): Promise<string | null> {
  const sent = await server.sendTransaction(tx);
  if (sent.status === "ERROR") return null;
  for (let i = 0; i < 40; i++) {
    const r = await server.getTransaction(sent.hash);
    if (r.status === "SUCCESS") return sent.hash;
    if (r.status === "FAILED") return null;
    await new Promise((res) => setTimeout(res, 1000));
  }
  return null;
}

async function callAs(server: rpc.Server, kp: Keypair, contract: string, method: string, args: xdr.ScVal[]): Promise<string | null> {
  const src = await server.getAccount(kp.publicKey());
  const tx = new TransactionBuilder(src, { fee: "1000000", networkPassphrase: Networks.TESTNET })
    .addOperation(new Contract(contract).call(method, ...args)).setTimeout(120).build();
  const prepared = await server.prepareTransaction(tx);
  prepared.sign(kp);
  return submitSigned(server, prepared);
}

async function readCall(server: rpc.Server, contract: string, method: string, args: xdr.ScVal[]): Promise<any> {
  const tx = new TransactionBuilder(new Account(Keypair.random().publicKey(), "0"), { fee: "100", networkPassphrase: Networks.TESTNET })
    .addOperation(new Contract(contract).call(method, ...args)).setTimeout(30).build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim) || !sim.result) return null;
  return scValToNative(sim.result.retval);
}

export type MigrationResult = { to: string; usdc: string | null; xlm: string | null; certificates: { id: number; hash: string | null }[]; xlmLeft: string };

export type MigrationProgress = MigrationResult & {
  stage: "usdc" | "certs" | "xlm" | "done";
  certIndex: number;
  certId: number;
  certs: string[];
};

/**
 * One-time migration of a custodial testnet account to the user's passkey smart account.
 * The old key signs only these moves, after the user proved control of the new smart account.
 * Work is split across requests: scanning every certificate in one request exceeds the subrequest limit,
 * and a failure after the funds moved used to leave the destination unrecorded.
 */
export function newMigration(to: string, certContracts: string[]): MigrationProgress {
  return { to, usdc: null, xlm: null, certificates: [], xlmLeft: "0", stage: "usdc", certIndex: 0, certId: 1, certs: [...new Set(certContracts.filter(Boolean))] };
}

export async function migrateStep(old: Keypair, state: MigrationProgress, usdcSac: string): Promise<MigrationProgress> {
  const server = new rpc.Server(RPC_URL);
  const from = old.publicKey();
  const to = state.to;
  if (state.stage === "usdc") {
    const usdc = await sacBal(server, usdcSac, from);
    if (usdc > 0n) state.usdc = await callAs(server, old, usdcSac, "transfer", [new Address(from).toScVal(), new Address(to).toScVal(), nativeToScVal(usdc, { type: "i128" })]);
    state.stage = "certs";
    return state;
  }
  if (state.stage === "certs") {
    let budget = 8;
    while (budget > 0 && state.certIndex < state.certs.length) {
      const cert = state.certs[state.certIndex];
      const n = Number((await readCall(server, cert, "cert_count", [])) ?? 0);
      budget--;
      if (state.certId > Math.min(n, 500)) { state.certIndex++; state.certId = 1; continue; }
      const id = state.certId;
      const owner = await readCall(server, cert, "owner_of", [nativeToScVal(id, { type: "u32" })]);
      budget--;
      state.certId++;
      if (String(owner) !== from) continue;
      const h = await callAs(server, old, cert, "transfer", [new Address(from).toScVal(), new Address(to).toScVal(), nativeToScVal(id, { type: "u32" })]);
      state.certificates.push({ id, hash: h });
      budget -= 6;
    }
    if (state.certIndex >= state.certs.length) state.stage = "xlm";
    return state;
  }
  if (state.stage === "xlm") {
    const hz = await fetch(`https://horizon-testnet.stellar.org/accounts/${from}`).then((r) => r.json() as any).catch(() => null);
    const native = hz?.balances?.find((b: any) => b.asset_type === "native");
    const stroops = native ? BigInt(Math.round(Number(native.balance) * 1e7)) : 0n;
    const entries = BigInt((hz?.subentry_count ?? 0) + 2);
    const reserve = entries * 5_000_000n + 20_000_000n;
    if (stroops > reserve) {
      const amount = stroops - reserve;
      state.xlm = await callAs(server, old, NATIVE_SAC, "transfer", [new Address(from).toScVal(), new Address(to).toScVal(), nativeToScVal(amount, { type: "i128" })]);
    }
    const left = await sacBal(server, NATIVE_SAC, from);
    state.xlmLeft = (Number(left) / 1e7).toFixed(7);
    state.stage = "done";
  }
  return state;
}
