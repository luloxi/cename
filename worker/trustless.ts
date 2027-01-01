import type { D1KV } from "./d1kv";
import { getQuote, insertQuote, makeQuote, PriceError, QUOTE_TTL, savedPrice, type QuoteRow } from "./pricing";
import type { SavedPrice } from "../src/currency";
import { Account, Address, Contract, Keypair, Operation, xdr as xdrNs, Networks, StrKey, TransactionBuilder, nativeToScVal, rpc, scValToNative } from "@stellar/stellar-sdk";
import { RPC_URL, USDC_ISSUER, USDC_SAC } from "../src/config";
import { feeBump, sponsorKey, submitBump } from "./paymaster";
import { passkeysOn, relaySmart } from "./passkey";
import { EscrowError, HTTP_STATUS } from "../src/escrow/errors";
import { deployedContractId } from "../src/escrow/deployId";
import {
  MILESTONE, MILESTONE_LABELS, MS_STATUS, PLATFORM_FEE_PCT, ROLE_OF, STATUS, TW_ID_BASE, USER_OPS, allowedOp, deriveStatus,
  decodeEvidence, encodeEvidence, operatorSteps, refundAmount, refundableIndexes, splitQuarters, toUnits, toView,
  type OperatorStep, type TwMilestone, type TwRecord, type TxLabel, type UserOp,
} from "../src/escrow/mapping";

const TW_API = "https://dev.api.trustlesswork.com";
const PENDING_TTL = 900;

import { anchorCertificate, finishCertificate, resolveDelivery, type StorageEnv } from "./storage";

export interface TrustlessEnv {
  DB: D1Database;
  KV: D1KV;
  FAUCET_SECRET: string;
  ESCROW_PROVIDER?: string;
  TRUSTLESS_WORK_API_KEY?: string;
  TW_RESOLVER_SECRET?: string;
  CERT_CONTRACT_ID?: string;
  MEDIA?: R2Bucket;
  PINATA_JWT?: string;
  STORAGE_ENV?: string;
}
export type TrustlessDeps = {
  sessionAddress: (req: Request) => Promise<string | null>;
  verifyMessage: (address: string, message: string, signature: string) => boolean;
  priceOk: (artist: string, total: bigint, royaltyBps: number) => Promise<boolean>;
  legacyPrice?: (artist: string, total: bigint, royaltyBps: number) => Promise<SavedPrice | null>;
};

export const trustlessConfigured = (env: TrustlessEnv) => !!env.TRUSTLESS_WORK_API_KEY && !!env.TW_RESOLVER_SECRET && !!env.CERT_CONTRACT_ID;
export const trustlessEnabled = (env: TrustlessEnv) => env.ESCROW_PROVIDER === "trustless" && trustlessConfigured(env);

export class TrustlessWork {
  constructor(private readonly key: string) {}

  private async call<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
    let res: Response;
    try {
      res = await fetch(TW_API + path, {
        method,
        headers: { "x-api-key": this.key, "content-type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new EscrowError("provider_unavailable");
    }
    const text = await res.text();
    let data: any = null;
    try { data = JSON.parse(text); } catch { data = null; }
    if (!res.ok) {
      const detail = String(data?.message ?? text).slice(0, 240);
      throw new EscrowError(res.status >= 502 ? "provider_unavailable" : "provider_rejected", detail);
    }
    return data as T;
  }

  async build(path: string, body: Record<string, unknown>, opts?: { retryNotFound?: boolean }): Promise<string> {
    for (let attempt = 0; ; attempt++) {
      try {
        const d = await this.call<{ unsignedTransaction?: string }>("POST", path, body);
        if (typeof d?.unsignedTransaction !== "string") throw new EscrowError("provider_rejected", "no transaction");
        return d.unsignedTransaction;
      } catch (e) {
        if (!EscrowError.is(e) || e.code !== "provider_rejected" || /already/i.test(e.detail ?? "") || (opts?.retryNotFound === false && /not found/i.test(e.detail ?? "")) || attempt >= 2) throw e;
        await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
      }
    }
  }

  async submit(signedXdr: string): Promise<{ contractId?: string }> {
    const d = await this.call<{ status?: string; contractId?: string; message?: string }>("POST", "/helper/send-transaction", { signedXdr });
    if (d?.status !== "SUCCESS") throw new EscrowError("provider_rejected", d?.message);
    return { contractId: d.contractId };
  }

  async milestones(contractId: string): Promise<TwMilestone[]> {
    try { return parseMilestones(await onChainMilestones(contractId)); } catch {}
    const d = await this.call<unknown[]>("GET", `/helper/get-escrow-by-contract-ids?contractIds[]=${contractId}&validateOnChain=true`);
    const e: any = Array.isArray(d) ? d.find((x: any) => x?.contractId === contractId) : null;
    if (!e) throw new EscrowError("not_found", "escrow");
    return parseMilestones(e.milestones);
  }
}

async function onChainMilestones(contractId: string): Promise<unknown> {
  const sim = await new rpc.Server(RPC_URL).simulateTransaction(
    new TransactionBuilder(new Account(Keypair.random().publicKey(), "0"), { fee: "100", networkPassphrase: Networks.TESTNET })
      .addOperation(new Contract(contractId).call("get_escrow")).setTimeout(30).build(),
  );
  if (rpc.Api.isSimulationError(sim) || !sim.result) throw new EscrowError("not_found", "escrow");
  const e: any = scValToNative(sim.result.retval);
  if (!Array.isArray(e?.milestones)) throw new EscrowError("not_found", "escrow");
  return e.milestones.map((m: any) => ({ ...m, amount: typeof m?.amount === "number" ? m.amount : toUnits(BigInt(String(m?.amount ?? "x"))) }));
}


async function escrowScVal(contractId: string): Promise<xdrNs.ScVal> {
  const sim = await new rpc.Server(RPC_URL).simulateTransaction(
    new TransactionBuilder(new Account(Keypair.random().publicKey(), "0"), { fee: "100", networkPassphrase: Networks.TESTNET })
      .addOperation(new Contract(contractId).call("get_escrow")).setTimeout(30).build(),
  );
  if (rpc.Api.isSimulationError(sim) || !sim.result) throw new EscrowError("not_found", "escrow");
  return sim.result.retval;
}

async function buildLocally(source: string, contractId: string, method: string, args: xdrNs.ScVal[] | Promise<xdrNs.ScVal[]>): Promise<string> {
  const server = new rpc.Server(RPC_URL);
  const [acc, resolvedArgs] = await Promise.all([server.getAccount(source), Promise.resolve(args)]);
  const tx = new TransactionBuilder(acc, { fee: "100000", networkPassphrase: Networks.TESTNET })
    .addOperation(new Contract(contractId).call(method, ...resolvedArgs)).setTimeout(300).build();
  try { return (await server.prepareTransaction(tx)).toXDR(); }
  catch (e) { throw new EscrowError("provider_rejected", String((e as Error)?.message ?? e).slice(0, 200)); }
}

const sym = (v: string) => nativeToScVal(v, { type: "string" });
const addr = (a: string) => new Address(a).toScVal();
const u32v = (n: number) => nativeToScVal(n, { type: "u32" });
function parseMilestones(raw: unknown): TwMilestone[] {
  if (!Array.isArray(raw) || raw.length !== 4) throw new EscrowError("provider_rejected", "milestones");
  return raw.map((m: any) => {
    const f = m?.flags ?? {};
    if (typeof m?.amount !== "number") throw new EscrowError("provider_rejected", "milestone amount");
    return {
      description: String(m.description ?? ""), amount: m.amount, status: String(m.status ?? ""), evidence: String(m.evidence ?? ""),
      receiver: String(m.receiver ?? ""),
      flags: { approved: !!f.approved, released: !!f.released, disputed: !!f.disputed, resolved: !!f.resolved },
    };
  });
}

const recKey = (id: number) => `tw:c:${id}`;
type Pending = { id: number; label: TxLabel; signer: string };

async function loadRecord(env: TrustlessEnv, id: number): Promise<TwRecord> {
  const r = (await env.KV.get(recKey(id), "json")) as TwRecord | null;
  if (!r) throw new EscrowError("not_found");
  return r;
}
async function nextCount(env: TrustlessEnv): Promise<number> {
  const row = await env.DB.prepare(
    "INSERT INTO kv (key, value) VALUES ('tw:count', '1') ON CONFLICT(key) DO UPDATE SET value = CAST(value AS INTEGER) + 1 RETURNING value",
  ).first<{ value: string }>();
  const n = Number(row?.value);
  if (!Number.isInteger(n) || n < 1) throw new EscrowError("provider_unavailable", "counter");
  return n;
}
const saveRecord = (env: TrustlessEnv, r: TwRecord) => env.KV.put(recKey(r.id), JSON.stringify(r));
const txHash = (xdr: string) => {
  try { return Buffer.from(TransactionBuilder.fromXDR(xdr, Networks.TESTNET).hash()).toString("hex"); }
  catch { throw new EscrowError("bad_request", "xdr"); }
};
export async function trustlessParties(env: TrustlessEnv, id: number) {
  try {
    const rec = await loadRecord(env, id);
    if (!rec.contractId || !env.TRUSTLESS_WORK_API_KEY) return null;
    const v = toView(rec, await new TrustlessWork(env.TRUSTLESS_WORK_API_KEY).milestones(rec.contractId), USDC_SAC);
    return { artist: v.artist, collector: v.collector, title: v.title, status: v.status, work_url: v.work_url, created_at: v.created_at, total: Number(v.total || 0) / 1e7, cert_id: Number(v.cert_id || 0) };
  } catch {
    return null;
  }
}
async function remember(env: TrustlessEnv, xdr: string, p: Pending) {
  await env.KV.put(`tw:tx:${txHash(xdr)}`, JSON.stringify(p), { expirationTtl: PENDING_TTL });
}
export async function builtFor(env: TrustlessEnv, xdr: string): Promise<string | null> {
  const p = (await env.KV.get(`tw:tx:${txHash(xdr)}`, "json")) as Pending | null;
  return p?.signer ?? null;
}

type Body = Record<string, unknown>;
const field = {
  address(b: Body, k: string): string {
    const v = b[k];
    if (typeof v !== "string" || !(StrKey.isValidEd25519PublicKey(v) || StrKey.isValidContract(v))) throw new EscrowError("bad_request", k);
    return v;
  },
  text(b: Body, k: string, max: number, min = 1): string {
    const v = b[k];
    if (typeof v !== "string" || v.trim().length < min || v.length > max) throw new EscrowError("bad_request", k);
    return v.trim();
  },
  int(b: Body, k: string, min: number, max: number): number {
    const v = b[k];
    if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max) throw new EscrowError("bad_request", k);
    return v;
  },
  stroops(b: Body, k: string): bigint {
    const v = b[k];
    if (typeof v !== "string" || !/^[1-9][0-9]{0,15}$/.test(v)) throw new EscrowError("bad_request", k);
    return BigInt(v);
  },
};
async function readBody(req: Request): Promise<Body> {
  const b = await req.json().catch(() => null);
  if (!b || typeof b !== "object" || Array.isArray(b)) throw new EscrowError("bad_request", "body");
  return b as Body;
}
const isUserOp = (v: unknown): v is UserOp => typeof v === "string" && (USER_OPS as readonly string[]).includes(v);
const now = () => Math.floor(Date.now() / 1000);

class TrustlessService {
  private readonly tw: TrustlessWork;
  private readonly operator: Keypair;
  private readonly resolver: Keypair;

  constructor(private readonly env: TrustlessEnv, private readonly deps: TrustlessDeps) {
    this.tw = new TrustlessWork(env.TRUSTLESS_WORK_API_KEY!);
    this.operator = Keypair.fromSecret(env.FAUCET_SECRET);
    this.resolver = Keypair.fromSecret(env.TW_RESOLVER_SECRET!);
  }

  async count() {
    return TW_ID_BASE + Number((await this.env.KV.get("tw:count")) || 0);
  }

  async deployedIds() {
    const out: number[] = [];
    let cursor: string | undefined;
    do {
      const page = await this.env.KV.list({ prefix: "tw:c:", cursor, limit: 1000 });
      const recs = await Promise.all(page.keys.map((k) => this.env.KV.get<TwRecord>(k.name, "json")));
      for (const rec of recs) {
        if (rec && rec.contractId && rec.txs?.deploy && Number.isInteger(rec.id) && rec.id > TW_ID_BASE) out.push(rec.id);
      }
      cursor = page.list_complete ? undefined : page.cursor;
    } while (cursor);
    return out.sort((a, b) => b - a);
  }

  async view(id: number) {
    const rec = await loadRecord(this.env, id);
    if (!rec.contractId || !rec.txs.deploy) throw new EscrowError("not_found");
    let ms = await this.tw.milestones(rec.contractId);
    if (rec.txs.fund && operatorSteps(ms, rec.certId > 0).length) {
      await this.settle(rec).catch(() => {});
      ms = await this.tw.milestones(rec.contractId);
    }
    return toView(rec, ms, USDC_SAC);
  }

  async create(b: Body) {
    const collector = field.address(b, "signer"), artist = field.address(b, "artist");
    if (collector === artist) throw new EscrowError("bad_request", "artist");
    const title = field.text(b, "title", 120), brief = field.text(b, "brief", 400);
    const deadlineSecs = field.int(b, "deadlineSecs", 60, 366 * 86400), idem = field.text(b, "idem", 64, 8);
    const idemKey = `tw:idem:${idem}`;
    let id = Number(await this.env.KV.get(idemKey)) || 0;
    let rec: TwRecord;
    if (id) {
      rec = await loadRecord(this.env, id);
      if (rec.collector !== collector) throw new EscrowError("forbidden");
      if (rec.txs.deploy) return { id, xdr: null };
    } else {
      let total: bigint, royaltyBps: number;
      let quote: QuoteRow | null = null;
      let price: SavedPrice | null = null;
      if (b.typeId !== undefined || b.quoteId !== undefined) {
        try {
          if (b.quoteId !== undefined) {
            quote = await getQuote(this.env, b.quoteId);
            if (!quote || quote.commission_id !== null || Date.now() - quote.created_at > QUOTE_TTL ||
                quote.collector !== collector || quote.artist !== artist ||
                (b.typeId !== undefined && b.typeId !== quote.type_id) ||
                (b.slug !== undefined && b.slug !== quote.slug)) throw new EscrowError("bad_price");
          } else {
            quote = await makeQuote(this.env, { slug: b.slug, typeId: b.typeId, artist, collector });
          }
        } catch (e) {
          if (e instanceof PriceError) throw new EscrowError(e.code === "rate_unavailable" ? "provider_unavailable" : e.code);
          throw e;
        }
        total = BigInt(quote.total);
        royaltyBps = quote.royalty_bps;
        price = savedPrice(quote);
      } else {
        total = field.stroops(b, "total");
        royaltyBps = field.int(b, "royaltyBps", 0, 5000);
        if (!(await this.deps.priceOk(artist, total, royaltyBps))) throw new EscrowError("bad_price");
        if (this.deps.legacyPrice) price = await this.deps.legacyPrice(artist, total, royaltyBps);
      }
      id = TW_ID_BASE + (await nextCount(this.env));
      if (quote) {
        if (b.quoteId !== undefined) {
          const claimed = await this.env.DB.prepare("UPDATE commission_prices SET commission_id = ? WHERE id = ? AND commission_id IS NULL RETURNING id").bind(id, quote.id).first();
          if (!claimed) throw new EscrowError("bad_price");
        } else {
          await insertQuote(this.env, { ...quote, commission_id: id });
        }
      } else if (price) {
        await insertQuote(this.env, {
          id: crypto.randomUUID(), commission_id: id, collector, artist, slug: "", type_id: "",
          currency: price.currency, price_ars: price.priceArs, total: total.toString(), royalty_bps: royaltyBps,
          exchange_rate: price.exchangeRate, rate_source: price.rateSource, created_at: price.at,
        });
      }
      await this.env.KV.put(idemKey, String(id), { expirationTtl: 86400 });
      rec = {
        id, contractId: "", engagementId: `cename-${id}`, collector, artist, title, brief, total: total.toString(), royaltyBps,
        ...(price ? { price } : {}),
        createdAt: now(), deadline: now() + deadlineSecs, extension: null, extensions: 0, certId: 0, txs: {},
      };
      await saveRecord(this.env, rec);
    }
    const quarters = splitQuarters(BigInt(rec.total));
    const xdr = await this.tw.build("/deployer/multi-release", {
      signer: collector, engagementId: rec.engagementId, title: rec.title, description: rec.brief,
      roles: {
        approver: collector, serviceProvider: artist, platformAddress: this.operator.publicKey(),
        releaseSigner: this.operator.publicKey(), disputeResolver: this.resolver.publicKey(),
      },
      platformFee: PLATFORM_FEE_PCT,
      milestones: quarters.map((q, i) => ({ description: MILESTONE_LABELS[i], amount: toUnits(q), receiver: artist })),
      trustline: { address: USDC_ISSUER, symbol: "USDC" },
    });
    await remember(this.env, xdr, { id, label: "deploy", signer: collector });
    return { id, xdr };
  }

  async build(id: number, b: Body) {
    const signer = field.address(b, "signer");
    const rec = await loadRecord(this.env, id);
    const isSetup = b.op === "setup";
    const op = isSetup ? this.nextSetupOp(rec) : b.op;
    if (op === null) return { xdr: null, op: null };
    if (!isUserOp(op)) throw new EscrowError("bad_request", "op");
    if (signer !== rec[ROLE_OF[op]]) throw new EscrowError("forbidden");
    let ms: TwMilestone[] | null = null;
    if (!isSetup) {
      if (rec.txs.fund) await this.settle(rec);
      ms = await this.tw.milestones(rec.contractId);
      const status = deriveStatus(ms);
      if (op === "fund" ? !!rec.txs.fund : !allowedOp(op, status, ms)) throw new EscrowError("bad_state", op);
      if (ROLE_OF[op] === "artist" && now() > rec.deadline) throw new EscrowError("deadline_passed");
      if (op === "dispute" && now() <= rec.deadline) throw new EscrowError("deadline_not_reached");
    }

    const c = rec.contractId;
    const status_ = (i: number, newStatus: string, newEvidence = "") =>
      this.buildOrLocal(() => this.tw.build("/escrow/multi-release/change-milestone-status", { contractId: c, milestoneIndex: String(i), newStatus, newEvidence, serviceProvider: signer }, { retryNotFound: false }), () => {
        const update = nativeToScVal({ evidence: newEvidence ? newEvidence : null, index: i, status: newStatus }, { type: { evidence: ["symbol", "string"], index: ["symbol", "u32"], status: ["symbol", "string"] } });
        return buildLocally(signer, c, "change_milestone_status", [xdrNs.ScVal.scvVec([update]), addr(signer)]);
      });
    const approve = (i: number) => isSetup
      ? buildLocally(signer, c, "approve_milestone", [u32v(i), addr(signer)])
      : this.buildOrLocal(() => this.tw.build("/escrow/multi-release/approve-milestone", { contractId: c, milestoneIndex: String(i), approver: signer }, { retryNotFound: false }), () => buildLocally(signer, c, "approve_milestone", [u32v(i), addr(signer)]));
    const evidence = async () => {
      const url = field.text(b, "url", 500), hash = field.text(b, "hash", 128);
      try {
        const fixed = await resolveDelivery(this.env as unknown as StorageEnv, url, hash);
        return encodeEvidence(fixed.url, fixed.hash);
      } catch (e) {
        if (String((e as Error).message) === "hash_mismatch") throw new EscrowError("bad_request", "hash_mismatch");
        throw e;
      }
    };
    let label: TxLabel = op, xdr: string;
    switch (op) {
      case "fund": {
        const localFund = () => buildLocally(signer, c, "fund_escrow", escrowScVal(c).then((ev) => [addr(signer), ev, nativeToScVal(BigInt(rec.total), { type: "i128" })]));
        xdr = isSetup ? await localFund() : await this.buildOrLocal(() => this.tw.build("/escrow/multi-release/fund-escrow", { contractId: c, signer, amount: toUnits(BigInt(rec.total)) }, { retryNotFound: false }), localFund);
        break;
      }
      case "approveBudget": xdr = await approve(MILESTONE.budget); break;
      case "approveJpg": xdr = await approve(MILESTONE.jpg); break;
      case "accept": xdr = await status_(MILESTONE.budget, MS_STATUS.accepted); break;
      case "sketches": xdr = await status_(MILESTONE.sketches, MS_STATUS.delivered, await evidence()); break;
      case "jpg": xdr = await status_(MILESTONE.jpg, MS_STATUS.delivered, await evidence()); break;
      case "finals": xdr = await status_(MILESTONE.finals, MS_STATUS.delivered, await evidence()); break;
      case "approveSketches": xdr = await approve(MILESTONE.sketches); break;
      case "approveFinals": xdr = await approve(MILESTONE.finals); break;
      case "dispute": {
        const i = refundableIndexes(ms!)[0];
        label = `dispute${i as 0 | 1 | 2 | 3}`;
        xdr = await this.buildOrLocal(() => this.tw.build("/escrow/multi-release/dispute-milestone", { contractId: c, milestoneIndex: String(i), signer }, { retryNotFound: false }), () => buildLocally(signer, c, "dispute_milestone", [u32v(i), addr(signer)]));
        break;
      }
    }
    await remember(this.env, xdr, { id, label, signer });
    return { xdr, op };
  }

  private nextSetupOp(rec: TwRecord): UserOp | null {
    if (!rec.txs.fund) return "fund";
    if (!rec.txs.approveBudget) return "approveBudget";
    if (!rec.txs.approveJpg) return "approveJpg";
    return null;
  }

  private async buildOrLocal(viaTw: () => Promise<string>, local: () => Promise<string>): Promise<string> {
    try { return await viaTw(); }
    catch (e) {
      if (!EscrowError.is(e) || e.code !== "provider_rejected" || !/not found/i.test(e.detail ?? "")) throw e;
      console.warn("trustless build fell back to local: " + e.detail);
      return local();
    }
  }

  private async submitSponsored(signedXdr: string, deploy: boolean): Promise<{ contractId?: string }> {
    const sponsor = sponsorKey(this.env);
    if (sponsor) {
      let fb;
      try {
        const inner = TransactionBuilder.fromXDR(signedXdr, Networks.TESTNET);
        if (!("innerTransaction" in inner) && inner.signatures.length) fb = feeBump(sponsor, inner as any);
      } catch { fb = undefined; }
      if (fb) {
        const r = await submitBump(fb);
        if (r.status === "SUCCESS") {
          if (!deploy) return {};
          let rv = r.returnValue;
          if (!rv) {
            const got = await new rpc.Server(RPC_URL).getTransaction(r.hash);
            rv = got.status === "SUCCESS" ? got.returnValue : undefined;
          }
          const v = rv ? scValToNative(rv) : null;
          return { contractId: deployedContractId(v) };
        }
        if (r.status !== "ERROR") throw new EscrowError("provider_rejected", r.status);
      }
    }
    return this.tw.submit(signedXdr);
  }

  /** Passkey smart account: the client sends the unsigned transaction it was given plus the func and auth entries it signed. */
  async submitPasskey(req: Request, b: Body) {
    if (!passkeysOn(req, this.env as any)) throw new EscrowError("not_found");
    const unsigned = field.text(b, "xdr", 20_000);
    const hash = txHash(unsigned);
    const p = (await this.env.KV.get(`tw:tx:${hash}`, "json")) as Pending | null;
    if (!p) throw new EscrowError("bad_request", "unknown transaction");
    const session = await this.deps.sessionAddress(req);
    if (!session || session !== p.signer) throw new EscrowError("forbidden");
    const func = field.text(b, "func", 20_000);
    const auth = Array.isArray(b.auth) ? (b.auth as unknown[]).map(String) : [];
    if (auth.length > 8) throw new EscrowError("bad_request", "auth");
    const orig: any = TransactionBuilder.fromXDR(unsigned, Networks.TESTNET);
    const oop: any = orig.operations?.[0];
    if (!oop || oop.type !== "invokeHostFunction" || oop.func.toXDR("base64") !== func) throw new EscrowError("bad_request", "func");
    const origAuth: string[] = (oop.auth || []).map((a: xdrNs.SorobanAuthorizationEntry) => a.toXDR("base64"));
    const entries = auth.map((a) => xdrNs.SorobanAuthorizationEntry.fromXDR(a, "base64"));
    if (entries.length !== origAuth.length) throw new EscrowError("bad_request", "auth");
    for (let i = 0; i < entries.length; i++) {
      const before = xdrNs.SorobanAuthorizationEntry.fromXDR(origAuth[i], "base64");
      if (before.rootInvocation.toXDR("base64") !== entries[i].rootInvocation.toXDR("base64")) throw new EscrowError("bad_request", "auth");
    }
    const sent = await submitSmart(this.env, func, auth, entries);
    if (sent.status !== "SUCCESS") throw new EscrowError("provider_rejected", sent.status);
    let contractId: string | undefined;
    if (p.label === "deploy") {
      const got = await new rpc.Server(RPC_URL).getTransaction(sent.hash);
      const v = got.status === "SUCCESS" && got.returnValue ? scValToNative(got.returnValue) : null;
      contractId = deployedContractId(v);
    }
    const rec = await loadRecord(this.env, p.id);
    if (p.label === "deploy") {
      if (!contractId) throw new EscrowError("provider_rejected", "no contract id");
      rec.contractId = contractId;
    }
    rec.txs[p.label] = sent.hash;
    await saveRecord(this.env, rec);
    await this.env.KV.delete(`tw:tx:${hash}`);
    const skipSettle = p.label === "deploy" || p.label === "fund" || p.label === "approveBudget" || p.label === "approveJpg";
    const steps = rec.contractId && !skipSettle ? await this.settle(rec) : [];
    return { id: rec.id, hash: sent.hash, steps };
  }

  async submit(b: Body) {
    const signedXdr = field.text(b, "xdr", 20_000);
    const hash = txHash(signedXdr);
    const p = (await this.env.KV.get(`tw:tx:${hash}`, "json")) as Pending | null;
    if (!p) throw new EscrowError("bad_request", "unknown transaction");
    const res = await this.submitSponsored(signedXdr, p.label === "deploy");
    const rec = await loadRecord(this.env, p.id);
    if (p.label === "deploy") {
      if (!res.contractId) throw new EscrowError("provider_rejected", "no contract id");
      rec.contractId = res.contractId;
    }
    rec.txs[p.label] = hash;
    await saveRecord(this.env, rec);
    await this.env.KV.delete(`tw:tx:${hash}`);
    const skipSettle = p.label === "deploy" || p.label === "fund" || p.label === "approveBudget" || p.label === "approveJpg";
    const steps = rec.contractId && !skipSettle ? await this.settle(rec) : [];
    return { id: rec.id, hash, steps };
  }

  private async settle(rec: TwRecord) {
    const done: { label: TxLabel; hash: string }[] = [];
    let failures = 0;
    for (let round = 0; round < 10; round++) {
      const ms = await this.tw.milestones(rec.contractId);
      const [step] = operatorSteps(ms, rec.certId > 0);
      if (!step) break;
      try {
        const r = await this.runStep(rec, ms, step);
        rec.txs[r.label] = r.hash;
        await saveRecord(this.env, rec);
        done.push(r);
      } catch (e) {
        if (EscrowError.is(e) && /already (released|resolved)/i.test(e.detail ?? "")) break;
        if (!EscrowError.is(e) || e.code !== "provider_rejected" || ++failures > 2) throw e;
        await new Promise((r) => setTimeout(r, 1000));
      }
    }
    return done;
  }

  private async runStep(rec: TwRecord, ms: TwMilestone[], step: OperatorStep): Promise<{ label: TxLabel; hash: string }> {
    const c = rec.contractId;
    if (step.kind === "release") {
      const xdr = await this.buildOrLocal(
        () => this.tw.build("/escrow/multi-release/release-milestone-funds", { contractId: c, milestoneIndex: String(step.index), releaseSigner: this.operator.publicKey() }, { retryNotFound: false }),
        () => buildLocally(this.operator.publicKey(), c, "release_milestone_funds", [addr(this.operator.publicKey()), addr(this.operator.publicKey()), u32v(step.index)]),
      );
      return { label: `release${step.index as 0 | 1 | 2 | 3}`, hash: await this.signAndSubmit(xdr, this.operator) };
    }
    if (step.kind === "resolve") {
      const xdr = await this.tw.build("/escrow/multi-release/resolve-milestone-dispute", {
        contractId: c, milestoneIndex: String(step.index), disputeResolver: this.resolver.publicKey(),
        distributions: [{ address: rec.collector, amount: refundAmount(ms[step.index].amount) }],
      });
      return { label: `resolve${step.index as 0 | 1 | 2 | 3}`, hash: await this.signAndSubmit(xdr, this.resolver) };
    }
    const fin = decodeEvidence(ms[MILESTONE.finals].evidence);
    const anchored = await anchorCertificate(this.env as unknown as StorageEnv, this.env.CERT_CONTRACT_ID!, {
      commissionId: rec.id, escrow: c, artist: rec.artist, collector: rec.collector, title: rec.title,
      url: fin.url, hash: fin.hash, txs: { ...rec.txs } as Record<string, string>, amount: String(rec.total), royaltyBps: rec.royaltyBps,
    }).catch((e) => { console.warn("anchor failed", String(e).slice(0, 160)); return { url: fin.url, hash: fin.hash, certId: 0, ref: null }; });
    const r = await invokeContract(this.env.CERT_CONTRACT_ID!, this.operator, "mint", [
      nativeToScVal(rec.id, { type: "u32" }), nativeToScVal(c, { type: "string" }),
      new Address(rec.collector).toScVal(), new Address(rec.artist).toScVal(), new Address(USDC_SAC).toScVal(),
      nativeToScVal(rec.title, { type: "string" }), nativeToScVal(anchored.url, { type: "string" }),
      nativeToScVal(anchored.hash, { type: "string" }), nativeToScVal(BigInt(rec.total), { type: "i128" }),
      nativeToScVal(rec.royaltyBps, { type: "u32" }),
    ]);
    rec.certId = Number(r.value);
    await finishCertificate(this.env as unknown as StorageEnv, this.env.CERT_CONTRACT_ID!, rec.certId, anchored.ref).catch((e) => console.warn("cert ref failed", String(e).slice(0, 160)));
    return { label: "mint", hash: r.hash };
  }

  private async signAndSubmit(xdr: string, kp: Keypair) {
    const tx = TransactionBuilder.fromXDR(xdr, Networks.TESTNET);
    tx.sign(kp);
    await this.submitSponsored(tx.toXDR(), false);
    return Buffer.from(tx.hash()).toString("hex");
  }

  async extension(req: Request, id: number, b: Body) {
    const rec = await loadRecord(this.env, id);
    const op = b.op;
    if (op !== "request" && op !== "accept" && op !== "reject") throw new EscrowError("bad_request", "op");
    const who = op === "request" ? rec.artist : rec.collector;
    const newDeadline = op === "request" ? field.int(b, "newDeadline", 1, 4_102_444_800) : 0;
    const message = `CENAME extension\n${id}\n${op}\n${newDeadline || ""}`;
    const signed = typeof b.signature === "string" && this.deps.verifyMessage(who, message, b.signature);
    if (!signed && (await this.deps.sessionAddress(req)) !== who) throw new EscrowError("forbidden");
    const status = deriveStatus(await this.tw.milestones(rec.contractId));
    if (status > STATUS.finals) throw new EscrowError("bad_state");
    if (op === "request") {
      if (newDeadline <= rec.deadline || newDeadline <= now()) throw new EscrowError("bad_request", "newDeadline");
      rec.extension = { deadline: newDeadline, reason: field.text(b, "reason", 300) };
    } else {
      if (!rec.extension) throw new EscrowError("bad_state", "no extension");
      if (op === "accept") { rec.deadline = rec.extension.deadline; rec.extensions += 1; }
      rec.extension = null;
    }
    await saveRecord(this.env, rec);
    return { ok: true };
  }
}

async function invokeContract(contractId: string, kp: Keypair, method: string, args: ReturnType<typeof nativeToScVal>[]) {
  const server = new rpc.Server(RPC_URL);
  for (let attempt = 0; ; attempt++) {
    try {
      const acc = await server.getAccount(kp.publicKey());
      const built = new TransactionBuilder(acc, { fee: "100000", networkPassphrase: Networks.TESTNET })
        .addOperation(new Contract(contractId).call(method, ...args)).setTimeout(120).build();
      const tx = await server.prepareTransaction(built);
      tx.sign(kp);
      const sent = await server.sendTransaction(tx);
      if (sent.status === "ERROR") throw new Error("rejected");
      for (let i = 0; i < 30; i++) {
        await new Promise((r) => setTimeout(r, 1500));
        const r = await server.getTransaction(sent.hash);
        if (r.status === "SUCCESS") return { hash: sent.hash, value: r.returnValue ? scValToNative(r.returnValue) : null };
        if (r.status === "FAILED") throw new EscrowError("provider_rejected", method);
      }
      throw new EscrowError("provider_unavailable", method);
    } catch (e) {
      if (EscrowError.is(e) || attempt >= 2) throw e;
      await new Promise((r) => setTimeout(r, 1000 + attempt * 1500));
    }
  }
}

const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

export async function handleTrustless(req: Request, env: TrustlessEnv, path: string, deps: TrustlessDeps): Promise<Response> {
  try {
    if (!trustlessConfigured(env)) throw new EscrowError("not_configured");
    const svc = new TrustlessService(env, deps);
    const m = path.match(/^\/api\/escrow\/tw(?:\/(\d+))?(\/[a-z-]+)?$/);
    if (!m) throw new EscrowError("not_found");
    const id = m[1] ? Number(m[1]) : 0, tail = m[2] ?? "", method = req.method;
    if (id && id <= TW_ID_BASE) throw new EscrowError("not_found");
    if (!id && tail === "/count" && method === "GET") return json({ count: await svc.count(), ids: await svc.deployedIds() });
    if (!id && !tail && method === "POST") {
      if (!trustlessEnabled(env)) throw new EscrowError("not_configured");
      return json(await svc.create(await readBody(req)));
    }
    if (!id && tail === "/submit" && method === "POST") return json(await svc.submit(await readBody(req)));
    if (!id && tail === "/submit-passkey" && method === "POST") return json(await svc.submitPasskey(req, await readBody(req)));
    if (id && !tail && method === "GET") return json(await svc.view(id));
    if (id && tail === "/build" && method === "POST") return json(await svc.build(id, await readBody(req)));
    if (id && tail === "/extension" && method === "POST") return json(await svc.extension(req, id, await readBody(req)));
    throw new EscrowError("not_found");
  } catch (e) {
    const err = EscrowError.is(e) ? e : new EscrowError("provider_unavailable");
    if (!EscrowError.is(e)) console.error("trustless", e);
    return json({ error: err.code, detail: err.detail }, HTTP_STATUS[err.code]);
  }
}

/**
 * Submits a Soroban call authorized by a passkey smart account.
 * Tries the OpenZeppelin relayer first. If it refuses (for example a deploy, which it only sponsors for smart accounts),
 * the CENAME sponsor account becomes the transaction source and pays the fee. It cannot authorize anything for the user.
 */
export async function submitSmart(env: TrustlessEnv, funcB64: string, authB64: string[], entries: xdrNs.SorobanAuthorizationEntry[]): Promise<{ hash: string; status: string }> {
  const relayed = await relaySmart(funcB64, authB64).catch(() => null);
  if (relayed) return { hash: relayed, status: "SUCCESS" };
  const sponsor = sponsorKey(env as any);
  if (!sponsor) return { hash: "", status: "no_sponsor" };
  const server = new rpc.Server(RPC_URL);
  const acc = await server.getAccount(sponsor.publicKey());
  const tx = new TransactionBuilder(acc, { fee: "1000000", networkPassphrase: Networks.TESTNET })
    .addOperation(Operation.invokeHostFunction({ func: xdrNs.HostFunction.fromXDR(funcB64, "base64"), auth: entries }))
    .setTimeout(120).build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) return { hash: "", status: "simulation_failed" };
  const prepared = rpc.assembleTransaction(tx, sim).build();
  prepared.sign(sponsor);
  const sent = await server.sendTransaction(prepared);
  if (sent.status === "ERROR") return { hash: sent.hash, status: "ERROR" };
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    const r = await server.getTransaction(sent.hash);
    if (r.status !== "NOT_FOUND") return { hash: sent.hash, status: r.status };
  }
  return { hash: sent.hash, status: "PENDING" };
}
