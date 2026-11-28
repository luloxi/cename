import {
  Account, Address, Asset, BASE_FEE, Contract, Horizon, Keypair, Memo, Operation, TransactionBuilder,
  nativeToScVal, rpc, scValToNative, xdr,
} from "@stellar/stellar-sdk";
import * as freighter from "@stellar/freighter-api";
import { Buffer } from "buffer";
import { CONTRACT_ID, HORIZON_URL, NETWORK_PASSPHRASE, RPC_URL, USDC_ISSUER, USDC_SAC } from "./config";

export const server = new rpc.Server(RPC_URL);
export const horizon = new Horizon.Server(HORIZON_URL);
const contract = new Contract(CONTRACT_ID);
const USDC = new Asset("USDC", USDC_ISSUER);
const READER = "GACCLHPYOUDSE762U3NU2XCPQE27EVNVVS7PQIOSZAUT75ZRJFNW7ZFA";

export type Signer = { address: string; kind: "freighter" | "local"; sign: (xdr: string) => Promise<string>; signMessage: (msg: string) => Promise<string> };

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
  if (!c.isConnected) throw new Error("No encontramos Freighter. Instalalo desde freighter.app o usá las cuentas de prueba.");
  const a = await freighter.requestAccess();
  if (a.error) throw new Error(String(a.error));
  const net = await freighter.getNetworkDetails();
  if (net.networkPassphrase && net.networkPassphrase !== NETWORK_PASSPHRASE) throw new Error("Cambiá Freighter a Testnet para seguir.");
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
const u32 = (n: number) => nativeToScVal(n, { type: "u32" });
const u64 = (n: number | bigint) => nativeToScVal(BigInt(n), { type: "u64" });
const i128 = (n: bigint) => nativeToScVal(n, { type: "i128" });
const str = (s: string) => nativeToScVal(s, { type: "string" });

export const toUnits = (usdc: string | number) => BigInt(Math.round(Number(usdc) * 1e7));
export const fromUnits = (u: bigint | number) => Number(u) / 1e7;

// ---------- reads ----------
async function read(method: string, ...args: xdr.ScVal[]): Promise<any> {
  const tx = new TransactionBuilder(new Account(READER, "0"), { fee: BASE_FEE, networkPassphrase: NETWORK_PASSPHRASE })
    .addOperation(contract.call(method, ...args)).setTimeout(30).build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(friendly(sim.error));
  return scValToNative(sim.result!.retval);
}

export type Commission = {
  id: number; collector: string; artist: string; token: string; title: string; brief: string;
  total: bigint; advance: bigint; released: bigint; refunded: bigint; royalty_bps: number;
  created_at: bigint; deadline: bigint; status: number; work_url: string; work_hash: string; cert_id: number;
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
export async function invoke(signer: Signer, method: string, ...args: xdr.ScVal[]): Promise<{ hash: string; value: any }> {
  const source = await server.getAccount(signer.address);
  const built = new TransactionBuilder(source, { fee: "100000", networkPassphrase: NETWORK_PASSPHRASE })
    .addOperation(contract.call(method, ...args)).setTimeout(120).build();
  let prepared;
  try { prepared = await server.prepareTransaction(built); }
  catch (e: any) { throw new Error(friendly(String(e?.message ?? e))); }
  const signed = TransactionBuilder.fromXDR(await signer.sign(prepared.toXDR()), NETWORK_PASSPHRASE);
  const sent = await server.sendTransaction(signed);
  if (sent.status === "ERROR") throw new Error("La red rechazó la operación. Probá de nuevo.");
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 1500));
    const r = await server.getTransaction(sent.hash);
    if (r.status === "SUCCESS") return { hash: sent.hash, value: r.returnValue ? scValToNative(r.returnValue) : null };
    if (r.status === "FAILED") throw new Error("La operación falló en la red.");
  }
  throw new Error("La red tarda en responder. Revisá el estado en unos segundos.");
}

export const createCommission = (s: Signer, p: { artist: string; title: string; brief: string; total: bigint; advance: bigint; deadlineSecs: number; royaltyBps: number }) =>
  invoke(s, "create", addr(s.address), addr(p.artist), addr(USDC_SAC), str(p.title), str(p.brief), i128(p.total), i128(p.advance), u64(p.deadlineSecs), u32(p.royaltyBps));
export const accept = (s: Signer, id: number) => invoke(s, "accept", u32(id));
export const deliver = (s: Signer, id: number, url: string, hash: string) => invoke(s, "deliver", u32(id), str(url), str(hash));
export const approve = (s: Signer, id: number) => invoke(s, "approve", u32(id));
export const refund = (s: Signer, id: number) => invoke(s, "refund", u32(id));
export const setRegistry = (s: Signer, certId: number, reg: string) => invoke(s, "set_registry", u32(certId), str(reg));

// ---------- account setup (testnet) ----------
export async function fundWithFriendbot(a: string) {
  const r = await fetch(`https://friendbot.stellar.org/?addr=${a}`);
  if (!r.ok && r.status !== 400) throw new Error("Friendbot no respondió. Probá de nuevo.");
}

export async function ensureTrustline(s: Signer) {
  const acc = await horizon.loadAccount(s.address);
  if (acc.balances.some((x: any) => x.asset_code === "USDC" && x.asset_issuer === USDC_ISSUER)) return null;
  const tx = new TransactionBuilder(acc, { fee: "1000", networkPassphrase: NETWORK_PASSPHRASE })
    .addOperation(Operation.changeTrust({ asset: USDC })).setTimeout(120).build();
  const signed = TransactionBuilder.fromXDR(await s.sign(tx.toXDR()), NETWORK_PASSPHRASE);
  const r = await horizon.submitTransaction(signed as any);
  return r.hash;
}

export async function requestUsdc(a: string): Promise<string> {
  const r = await fetch("/api/faucet", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address: a }) });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "No pudimos enviarte USDC de prueba.");
  return j.hash;
}

export async function sha256(data: ArrayBuffer | string): Promise<string> {
  const buf = typeof data === "string" ? new TextEncoder().encode(data) : new Uint8Array(data);
  const h = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const ERRORS: Record<string, string> = {
  "#1": "No encontramos ese encargo.",
  "#2": "Ese paso no corresponde al estado actual del encargo.",
  "#3": "Revisá los montos: el anticipo no puede superar el total.",
  "#4": "Todavía no venció el plazo.",
  "#5": "El plazo ya venció.",
  "#6": "Las regalías no pueden superar el 50%.",
  "#7": "Ese certificado no es tuyo.",
};
function friendly(msg: string): string {
  const m = msg.match(/Error\(Contract, (#\d+)\)/);
  if (m && ERRORS[m[1]]) return ERRORS[m[1]];
  if (/balance|underfunded|insufficient/i.test(msg)) return "No te alcanza el saldo de USDC de prueba.";
  if (/trustline|non-existent/i.test(msg)) return "Tu cuenta todavía no acepta USDC. Tocá «Preparar cuenta».";
  return "Algo salió mal en la red. Probá de nuevo.";
}

// Direct USDC payment (donation) to the artist, signed by the visitor.
export async function donate(s: Signer, to: string, amount: number): Promise<string> {
  const acc = await horizon.loadAccount(s.address);
  const tx = new TransactionBuilder(acc, { fee: "1000", networkPassphrase: NETWORK_PASSPHRASE })
    .addOperation(Operation.payment({ destination: to, asset: USDC, amount: amount.toFixed(7) }))
    .addMemo(Memo.text("CENAME donacion")).setTimeout(120).build();
  const signed = TransactionBuilder.fromXDR(await s.sign(tx.toXDR()), NETWORK_PASSPHRASE);
  try { const r = await horizon.submitTransaction(signed as any); return r.hash; }
  catch (e: any) {
    const codes = JSON.stringify(e?.response?.data?.extras?.result_codes || "");
    if (/underfunded/.test(codes)) throw new Error("No te alcanza el saldo de USDC de prueba.");
    if (/no_trust|no_destination/.test(codes)) throw new Error("La cuenta de la artista todavía no puede recibir USDC.");
    throw new Error("No pudimos enviar la donación. Probá de nuevo.");
  }
}
