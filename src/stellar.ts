import {
  Account, Address, Asset, BASE_FEE, Contract, Horizon, Keypair, Memo, Operation, TransactionBuilder,
  nativeToScVal, rpc, scValToNative, xdr,
} from "@stellar/stellar-sdk";
import * as freighter from "@stellar/freighter-api";
import { Buffer } from "buffer";
import { err } from "./i18n";
import { CONTRACT_ID, HORIZON_URL, NETWORK_PASSPHRASE, RPC_URL, USDC_ISSUER, USDC_SAC } from "./config";

export const server = new rpc.Server(RPC_URL);
export const horizon = new Horizon.Server(HORIZON_URL);
const USDC = new Asset("USDC", USDC_ISSUER);
const READER = "GACCLHPYOUDSE762U3NU2XCPQE27EVNVVS7PQIOSZAUT75ZRJFNW7ZFA";

export type Signer = { address: string; kind: "freighter" | "local" | "embedded" | "kit"; sign: (xdr: string) => Promise<string>; signMessage: (msg: string) => Promise<string> };

const sep53 = async (msg: string) => Buffer.from(await crypto.subtle.digest("SHA-256", Buffer.concat([Buffer.from("Stellar Signed Message:\n"), Buffer.from(msg)])));

export function localSigner(secret: string): Signer {
  const kp = Keypair.fromSecret(secret);
  return {
    address: kp.publicKey(), kind: "local",
    sign: async (x) => { const tx = TransactionBuilder.fromXDR(x, NETWORK_PASSPHRASE); tx.sign(kp); return tx.toXDR(); },
    signMessage: async (m) => Buffer.from(kp.sign(await sep53(m))).toString("base64"),
  };
}

export async function freighterSigner(): Promise<Signer> {
  const c = await freighter.isConnected();
  if (!c.isConnected) throw new Error(err("noFreighter"));
  const a = await freighter.requestAccess();
  if (a.error) throw new Error(String(a.error));
  const net = await freighter.getNetworkDetails();
  if (net.networkPassphrase && net.networkPassphrase !== NETWORK_PASSPHRASE) throw new Error(err("wrongNet"));
  return {
    address: a.address, kind: "freighter",
    sign: async (x) => {
      const r = await freighter.signTransaction(x, { networkPassphrase: NETWORK_PASSPHRASE, address: a.address });
      if (r.error) throw new Error(String(r.error));
      return r.signedTxXdr;
    },
    signMessage: async (m) => {
      const r: any = await freighter.signMessage(m, { networkPassphrase: NETWORK_PASSPHRASE, address: a.address });
      if (r.error) throw new Error(String(r.error));
      const sm = r.signedMessage;
      return typeof sm === "string" ? sm : Buffer.from(sm).toString("base64");
    },
  };
}

// ---------- values ----------
const addr = (a: string) => new Address(a).toScVal();
export const u32 = (n: number) => nativeToScVal(n, { type: "u32" });
const u64 = (n: number | bigint) => nativeToScVal(BigInt(n), { type: "u64" });
const i128 = (n: bigint) => nativeToScVal(n, { type: "i128" });
export const str = (s: string) => nativeToScVal(s, { type: "string" });

export const toUnits = (usdc: string | number) => BigInt(Math.round(Number(usdc) * 1e7));
export const fromUnits = (u: bigint | number) => Number(u) / 1e7;

// ---------- reads ----------
const read = (method: string, ...args: xdr.ScVal[]) => readOn(CONTRACT_ID, method, ...args);
export async function readOn(contractId: string, method: string, ...args: xdr.ScVal[]): Promise<any> {
  const tx = new TransactionBuilder(new Account(READER, "0"), { fee: BASE_FEE, networkPassphrase: NETWORK_PASSPHRASE })
    .addOperation(new Contract(contractId).call(method, ...args)).setTimeout(30).build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(friendly(sim.error));
  return scValToNative(sim.result!.retval);
}

export type Commission = {
  id: number; collector: string; artist: string; token: string; title: string; brief: string;
  total: bigint; released: bigint; refunded: bigint; royalty_bps: number;
  created_at: bigint; deadline: bigint; status: number; sketch_url: string; sketch_hash: string; jpg_url: string; jpg_hash: string; work_url: string; work_hash: string; cert_id: number;
  ext_deadline: bigint; ext_reason: string; extensions: number;
  /** Set when the money is held by an external escrow contract (Trustless Work). */
  escrow?: string;
};
export type Certificate = {
  id: number; commission_id: number; owner: string; collector: string; artist: string; title: string;
  work_url: string; work_hash: string; amount: bigint; token: string; royalty_bps: number; issued_at: bigint; registry: string;
};

export const getCount = () => read("count") as Promise<number>;
export const getCommission = (id: number) => read("get", u32(id)) as Promise<Commission>;
export const getCertificate = (id: number) => read("certificate", u32(id)) as Promise<Certificate>;

export async function usdcBalance(a: string): Promise<number | null> {
  try {
    const acc = await horizon.loadAccount(a);
    const b = acc.balances.find((x: any) => x.asset_code === "USDC" && x.asset_issuer === USDC_ISSUER);
    return b ? Number((b as any).balance) : null;
  } catch { return -1; }
}

// ---------- writes ----------
export const invoke = (signer: Signer, method: string, ...args: xdr.ScVal[]) => invokeOn(CONTRACT_ID, signer, method, ...args);
export async function invokeOn(contractId: string, signer: Signer, method: string, ...args: xdr.ScVal[]): Promise<{ hash: string; value: any }> {
  const source = await server.getAccount(signer.address);
  const built = new TransactionBuilder(source, { fee: "100000", networkPassphrase: NETWORK_PASSPHRASE })
    .addOperation(new Contract(contractId).call(method, ...args)).setTimeout(120).build();
  let prepared;
  try { prepared = await server.prepareTransaction(built); }
  catch (e: any) { throw new Error(friendly(String(e?.message ?? e))); }
  const signed = TransactionBuilder.fromXDR(await signer.sign(prepared.toXDR()), NETWORK_PASSPHRASE);
  const sponsored = await submitSponsored(signed.toXDR());
  let sentHash: string;
  if (sponsored) sentHash = sponsored.hash;
  else {
    const sent = await server.sendTransaction(signed);
    if (sent.status === "ERROR") throw new Error(err("rejected"));
    sentHash = sent.hash;
  }
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 1500));
    const r = await server.getTransaction(sentHash);
    if (r.status === "SUCCESS") return { hash: sentHash, value: r.returnValue ? scValToNative(r.returnValue) : null };
    if (r.status === "FAILED") throw new Error(err("failed"));
  }
  throw new Error(err("slow"));
}

// Status (contract v2): 0 created · 1 budget ok (25%) · 2 sketches sent · 3 sketches ok (50%) · 4 JPG (75%) · 5 finals sent · 6 completed (100% + cert) · 7 refunded
export const createCommission = (s: Signer, p: { artist: string; title: string; brief: string; total: bigint; deadlineSecs: number; royaltyBps: number }) =>
  invoke(s, "create", addr(s.address), addr(p.artist), addr(USDC_SAC), str(p.title), str(p.brief), i128(p.total), u64(p.deadlineSecs), u32(p.royaltyBps));
export const accept = (s: Signer, id: number) => invoke(s, "accept", u32(id));
export const submitSketches = (s: Signer, id: number, url: string, hash: string) => invoke(s, "submit_sketches", u32(id), str(url), str(hash));
export const approveSketches = (s: Signer, id: number) => invoke(s, "approve_sketches", u32(id));
export const deliverJpg = (s: Signer, id: number, url: string, hash: string) => invoke(s, "deliver_jpg", u32(id), str(url), str(hash));
export const deliverFinals = (s: Signer, id: number, url: string, hash: string) => invoke(s, "deliver_finals", u32(id), str(url), str(hash));
export const approve = (s: Signer, id: number) => invoke(s, "approve", u32(id));
export const refund = (s: Signer, id: number) => invoke(s, "refund", u32(id));
export const requestExtension = (s: Signer, id: number, newDeadline: number, reason: string) => invoke(s, "request_extension", u32(id), u64(newDeadline), str(reason));
export const acceptExtension = (s: Signer, id: number) => invoke(s, "accept_extension", u32(id));
export const rejectExtension = (s: Signer, id: number) => invoke(s, "reject_extension", u32(id));
export const setRegistry = (s: Signer, certId: number, reg: string) => invoke(s, "set_registry", u32(certId), str(reg));

// ---------- account setup (testnet) ----------
export async function fundWithFriendbot(a: string) {
  const r = await fetch(`https://friendbot.stellar.org/?addr=${a}`);
  if (!r.ok && r.status !== 400) throw new Error(err("friendbot"));
}

export async function ensureTrustline(s: Signer) {
  const acc = await horizon.loadAccount(s.address);
  if (acc.balances.some((x: any) => x.asset_code === "USDC" && x.asset_issuer === USDC_ISSUER)) return null;
  const tx = new TransactionBuilder(acc, { fee: "1000", networkPassphrase: NETWORK_PASSPHRASE })
    .addOperation(Operation.changeTrust({ asset: USDC })).setTimeout(120).build();
  const signed = TransactionBuilder.fromXDR(await s.sign(tx.toXDR()), NETWORK_PASSPHRASE);
  const sp = await submitSponsored((signed as any).toXDR());
  if (sp) return sp.hash;
  const r = await horizon.submitTransaction(signed as any);
  return r.hash;
}

export async function requestUsdc(a: string): Promise<string> {
  const r = await fetch("/api/faucet", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address: a }) });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(err(j.error === "enough" ? "faucet" : "faucet"));
  return j.hash;
}

export async function sha256(data: ArrayBuffer | string): Promise<string> {
  const buf = typeof data === "string" ? new TextEncoder().encode(data) : new Uint8Array(data);
  const h = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function friendly(msg: string): string {
  const m = msg.match(/Error\(Contract, (#\d+)\)/);
  if (m) return err(m[1]);
  if (/balance|underfunded|insufficient/i.test(msg)) return err("balance");
  if (/trustline|non-existent/i.test(msg)) return err("trust");
  return err("generic");
}


/**
 * Paymaster: CENAME wraps the signed transaction in a fee bump and pays the network fee, so the user needs no XLM for fees.
 * Returns the fee-bump hash (what explorers show) and the inner hash. Null when the paymaster declines or fails, so the caller submits directly.
 */
export async function submitSponsored(signedXdr: string): Promise<{ hash: string; innerHash: string } | null> {
  try {
    const r = await fetch("/api/paymaster", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ xdr: signedXdr }) });
    const j: any = await r.json().catch(() => ({}));
    if (r.ok && typeof j.hash === "string") return { hash: j.hash, innerHash: String(j.innerHash || "") };
  } catch { /* fall back to submitting directly */ }
  return null;
}

// Direct USDC payment (donation) to the artist, signed by the visitor.
export async function donate(s: Signer, to: string, amount: number): Promise<string> {
  const acc = await horizon.loadAccount(s.address);
  const tx = new TransactionBuilder(acc, { fee: "1000", networkPassphrase: NETWORK_PASSPHRASE })
    .addOperation(Operation.payment({ destination: to, asset: USDC, amount: amount.toFixed(7) }))
    .addMemo(Memo.text("CENAME donacion")).setTimeout(120).build();
  const signed = TransactionBuilder.fromXDR(await s.sign(tx.toXDR()), NETWORK_PASSPHRASE);
  try { const sp = await submitSponsored((signed as any).toXDR()); if (sp) return sp.hash; const r = await horizon.submitTransaction(signed as any); return r.hash; }
  catch (e: any) {
    const codes = JSON.stringify(e?.response?.data?.extras?.result_codes || "");
    if (/underfunded/.test(codes)) throw new Error(err("balance"));
    if (/no_trust|no_destination/.test(codes)) throw new Error(err("artistNoUsdc"));
    throw new Error(err("donationFail"));
  }
}

/** Any Stellar wallet (xBull, Albedo, Lobstr, Hana, Rabet…) through Stellar Wallets Kit. Loaded only when the user picks it. */
export async function kitSigner(): Promise<Signer> {
  (globalThis as any).__cenameKit = "wallets";
  const { StellarWalletsKit } = await import("@creit.tech/stellar-wallets-kit/sdk");
  const { defaultModules } = await import("@creit.tech/stellar-wallets-kit/modules/utils");
  StellarWalletsKit.init({ modules: defaultModules(), network: NETWORK_PASSPHRASE as any });
  const { address } = await StellarWalletsKit.authModal();
  return {
    address, kind: "kit",
    sign: async (x) => (await StellarWalletsKit.signTransaction(x, { networkPassphrase: NETWORK_PASSPHRASE, address })).signedTxXdr,
    signMessage: async (m) => {
      const r: any = await StellarWalletsKit.signMessage(m, { networkPassphrase: NETWORK_PASSPHRASE, address });
      const sm = r.signedMessage;
      return typeof sm === "string" ? sm : Buffer.from(sm).toString("base64");
    },
  };
}
