import {
  Account, Address, BASE_FEE, Keypair, TransactionBuilder, Operation, rpc, scValToNative, xdr,
} from "@stellar/stellar-sdk";
import { Buffer } from "buffer";
import { NETWORK_PASSPHRASE, RPC_URL } from "./config";
import type { Signer } from "./stellar";

const WASM = "c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1";
const VERIFIER = "CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F";
const STORE = "cename.passkey";

let kitPromise: Promise<any> | null = null;
async function kit() {
  if (!kitPromise) kitPromise = (async () => {
    const { SmartAccountKit, IndexedDBStorage } = await import("smart-account-kit");
    return new SmartAccountKit({
      rpcUrl: RPC_URL,
      networkPassphrase: NETWORK_PASSPHRASE,
      accountWasmHash: WASM,
      webauthnVerifierAddress: VERIFIER,
      relayerUrl: `${location.origin}/api/passkey/relay`,
      storage: new IndexedDBStorage(),
      rpId: location.hostname === "localhost" ? "localhost" : "cename.com.ar",
    });
  })();
  return kitPromise;
}

const b64u = (b: ArrayBuffer | Uint8Array) => {
  const u = b instanceof Uint8Array ? b : new Uint8Array(b);
  let s = "";
  for (const x of u) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const fromB64u = (s: string) => {
  const t = s.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(t + "=".repeat((4 - (t.length % 4)) % 4)), (c) => c.charCodeAt(0));
};

async function post(path: string, body?: unknown) {
  const r = await fetch(path, { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}) });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "passkey");
  return j;
}

async function loginWithPasskey(contractId: string, credentialId: string) {
  const { nonce } = await post("/api/passkey/challenge");
  const cred = (await navigator.credentials.get({
    publicKey: {
      challenge: fromB64u(nonce),
      rpId: location.hostname === "localhost" ? "localhost" : "cename.com.ar",
      allowCredentials: [{ type: "public-key", id: fromB64u(credentialId) }],
      userVerification: "required",
      timeout: 60000,
    },
  })) as PublicKeyCredential | null;
  if (!cred) throw new Error("passkey");
  const res = cred.response as AuthenticatorAssertionResponse;
  await post("/api/passkey/login", {
    contractId, nonce, credentialId: b64u(cred.rawId),
    clientDataJSON: b64u(res.clientDataJSON), authenticatorData: b64u(res.authenticatorData), signature: b64u(res.signature),
  });
}

const server = new rpc.Server(RPC_URL);
const PLACEHOLDER = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 1)).publicKey();

function credAddress(e: xdr.SorobanAuthorizationEntry): string | null {
  const c: any = e.credentials;
  const m = JSON.stringify(c).match(/[GC][A-Z2-7]{55}/);
  if (m) return m[0];
  if (c.type === "sorobanCredentialsSourceAccount") return null;
  const a = c.address_v2?.address ?? c.address?.address ?? null;
  return typeof a === "string" ? a : a ? Address.fromScAddress(a).toString() : null;
}

async function relay(func: string, auth: string[]): Promise<string> {
  const r = await fetch("/api/passkey/relay", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ func, auth }) });
  const j: any = await r.json().catch(() => ({}));
  const hash = j?.data?.hash;
  if (!r.ok || !hash) throw new Error(j?.error || "relay");
  return hash;
}

async function waitTx(hash: string) {
  for (let i = 0; i < 40; i++) {
    const r = await server.getTransaction(hash);
    if (r.status === "SUCCESS") return r;
    if (r.status === "FAILED") throw new Error("failed");
    await new Promise((res) => setTimeout(res, 1500));
  }
  throw new Error("slow");
}

/** Signs the smart account's auth entries of an unsigned Soroban transaction and submits it through the relayer. */
async function connectedKit() {
  const k = await kit();
  if (!k.isConnected || k.contractId !== undefined && false) await k.connectWallet().catch(() => null);
  if (!k.isConnected) throw new Error("passkey_reconnect");
  return k;
}

export async function passkeySubmit(contractId: string, unsignedXdr: string, escrow = false): Promise<{ hash: string; value: any }> {
  const k = await connectedKit();
  const tx = TransactionBuilder.fromXDR(unsignedXdr, NETWORK_PASSPHRASE) as any;
  const op: any = tx.operations[0];
  if (tx.operations.length !== 1 || op.type !== "invokeHostFunction") throw new Error("bad_op");
  const validUntil = (await server.getLatestLedger()).sequence + 60;
  const signed: xdr.SorobanAuthorizationEntry[] = [];
  for (const e of (op.auth || []) as xdr.SorobanAuthorizationEntry[]) {
    if (credAddress(e) !== contractId) { signed.push(e); continue; }
    const count = (inv: any): number => 1 + (inv.subInvocations ?? inv.sub_invocations ?? []).reduce((n: number, c: any) => n + count(c), 0);
    const contexts = count((e as any).rootInvocation ?? (e as any).root_invocation);
    const out = await k.signAuthEntry(e.toXDR("base64"), { contextRuleIds: Array(contexts).fill(0), expiration: validUntil });
    signed.push(typeof out === "string" ? xdr.SorobanAuthorizationEntry.fromXDR(out, "base64") : out);

  }
  const placeholder = new Account(PLACEHOLDER, "0");
  const rebuilt = new TransactionBuilder(placeholder, { fee: BASE_FEE, networkPassphrase: NETWORK_PASSPHRASE })
    .addOperation(op.func ? Operation.invokeHostFunction({ func: op.func, auth: signed }) : op)
    .setTimeout(120).build();
  const sim = await server.simulateTransaction(rebuilt);
  const prepared = rpc.assembleTransaction(rebuilt, sim).build();
  const ihf: any = (prepared.toEnvelope() as any).v1.tx.operations[0].body.invokeHostFunctionOp;
  const func = ihf.hostFunction.toXDR("base64");
  const auth = ihf.auth.map((a: xdr.SorobanAuthorizationEntry) => a.toXDR("base64"));
  if (escrow) {
    const r = await fetch("/api/escrow/tw/submit-passkey", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ xdr: unsignedXdr, func, auth }) });
    const j: any = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "escrow");
    const hash = j.steps?.at(-1)?.hash ?? j.hash;
    return { hash, value: null, ...(j as object) } as any;
  }
  const hash = await relay(func, auth);
  const done: any = await waitTx(hash);
  return { hash, value: done.returnValue ? scValToNative(done.returnValue) : null };
}

export function passkeySigner(contractId: string): Signer {
  return {
    address: contractId,
    kind: "passkey" as any,
    sign: async () => { throw new Error("passkey_no_envelope"); },
    signMessage: async () => { throw new Error("passkey_no_message"); },
    submit: (xdrStr: string, escrow = false) => passkeySubmit(contractId, xdrStr, escrow),
  } as Signer;
}

export async function createPasskey(name: string): Promise<Signer> {
  const k = await kit();
  const w = await k.createWallet("CENAME", name || "CENAME", { autoSubmit: true, authenticatorSelection: { residentKey: "required", userVerification: "required" } });
  if (!w?.contractId) throw new Error("passkey");
  localStorage.setItem(STORE, JSON.stringify({ contractId: w.contractId, credentialId: w.credentialId }));
  await loginWithPasskey(w.contractId, w.credentialId);
  return passkeySigner(w.contractId);
}

export async function connectPasskey(): Promise<Signer> {
  const k = await kit();
  const r = await k.connectWallet({ prompt: true });
  const contractId = r?.contractId || k.contractId;
  const credentialId = r?.credentialId || k.credentialId;
  if (!contractId || !credentialId) throw new Error("passkey");
  localStorage.setItem(STORE, JSON.stringify({ contractId, credentialId }));
  await loginWithPasskey(contractId, credentialId);
  return passkeySigner(contractId);
}

export async function restorePasskey(): Promise<Signer | null> {
  const saved = localStorage.getItem(STORE);
  if (!saved) return null;
  const { contractId } = JSON.parse(saved);
  return contractId ? passkeySigner(contractId) : null;
}

export function forgetPasskey() { localStorage.removeItem(STORE); }

/** Creates a passkey smart account and moves the custodial account's funds and certificates to it. Keeps the old session until the move succeeds. */
export async function migrateToPasskey(): Promise<any> {
  const saved = localStorage.getItem(STORE);
  let w = saved ? JSON.parse(saved) as { contractId?: string; credentialId?: string } : null;
  if (!w?.contractId || !w?.credentialId) {
    const k = await kit();
    w = await k.createWallet("CENAME", "CENAME", { autoSubmit: true, authenticatorSelection: { residentKey: "required", userVerification: "required" } });
  }
  if (!w?.contractId || !w?.credentialId) throw new Error("passkey");
  const { nonce } = await post("/api/passkey/challenge");
  const cred = (await navigator.credentials.get({
    publicKey: {
      challenge: fromB64u(nonce),
      rpId: location.hostname === "localhost" ? "localhost" : "cename.com.ar",
      allowCredentials: [{ type: "public-key", id: fromB64u(w.credentialId) }],
      userVerification: "required",
      timeout: 60000,
    },
  })) as PublicKeyCredential | null;
  if (!cred) throw new Error("passkey");
  const res = cred.response as AuthenticatorAssertionResponse;
  localStorage.setItem(STORE, JSON.stringify({ contractId: w.contractId, credentialId: w.credentialId }));
  const body = {
    contractId: w.contractId, nonce, credentialId: b64u(cred.rawId),
    clientDataJSON: b64u(res.clientDataJSON), authenticatorData: b64u(res.authenticatorData), signature: b64u(res.signature),
  };
  let r = await post("/api/passkey/migrate", body);
  for (let i = 0; i < 20 && r?.pending; i++) r = await post("/api/passkey/migrate", { contractId: w.contractId });
  return { ...r, signer: passkeySigner(w.contractId) };
}
