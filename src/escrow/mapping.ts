// Pure mapping between a CENAME commission and a Trustless Work multi-release escrow (four 25% milestones).
// Shared by the Worker (decisions) and the browser (display); no I/O here.

export const TW_ID_BASE = 100_000;
export const STROOPS_PER_UNIT = 10_000_000n;
/** CENAME's share, set as the escrow platformFee. Trustless Work adds its 0.3% protocol fee: 1% in total. */
export const PLATFORM_FEE_PCT = 0.7;
export const PROTOCOL_FEE_PCT = 0.3;

export const MILESTONE = { budget: 0, sketches: 1, jpg: 2, finals: 3 } as const;
export const MILESTONE_LABELS = ["Budget", "Sketches", "JPG", "Finals"] as const;
export const MS_STATUS = { pending: "pending", accepted: "accepted", delivered: "delivered" } as const;

/** Same codes as the CENAME contract, so both providers render identically. */
export const STATUS = { created: 0, budget: 1, sketches: 2, sketchesOk: 3, jpg: 4, finals: 5, completed: 6, refunded: 7 } as const;
export type StatusCode = (typeof STATUS)[keyof typeof STATUS];

export type TwFlags = { approved: boolean; released: boolean; disputed: boolean; resolved: boolean };
export type TwMilestone = { description: string; amount: number; status: string; evidence: string; flags: TwFlags; receiver: string };

/** What CENAME keeps off-chain about a Trustless Work commission (Workers KV). */
export type TwRecord = {
  id: number;
  contractId: string;
  engagementId: string;
  collector: string;
  artist: string;
  title: string;
  brief: string;
  total: string;
  royaltyBps: number;
  createdAt: number;
  deadline: number;
  extension: { deadline: number; reason: string } | null;
  extensions: number;
  certId: number;
  txs: Partial<Record<TxLabel, string>>;
};

export const USER_OPS = ["fund", "approveBudget", "approveJpg", "accept", "sketches", "approveSketches", "jpg", "finals", "approveFinals", "dispute"] as const;
export type UserOp = (typeof USER_OPS)[number];
export type TxLabel = "deploy" | UserOp | `release${0 | 1 | 2 | 3}` | `dispute${0 | 1 | 2 | 3}` | `resolve${0 | 1 | 2 | 3}` | "mint";

export type CommissionView = {
  id: number; collector: string; artist: string; token: string; title: string; brief: string;
  total: string; released: string; refunded: string; royalty_bps: number; created_at: number; deadline: number; status: StatusCode;
  sketch_url: string; sketch_hash: string; jpg_url: string; jpg_hash: string; work_url: string; work_hash: string;
  cert_id: number; ext_deadline: number; ext_reason: string; extensions: number;
  escrow: string; txs: TwRecord["txs"];
};

export type OperatorStep = { kind: "release"; index: number } | { kind: "resolve"; index: number } | { kind: "mint" };

export const isTrustlessId = (id: number) => Number.isInteger(id) && id > TW_ID_BASE;

export function toStroops(amount: number): bigint {
  if (!Number.isFinite(amount) || amount < 0) throw new RangeError("amount");
  return BigInt(Math.round(amount * 1e7));
}
export const toUnits = (stroops: bigint) => Number(stroops) / 1e7;

/** Four quarters; the last one absorbs the remainder, like the CENAME contract. */
export function splitQuarters(total: bigint): [bigint, bigint, bigint, bigint] {
  if (total <= 0n) throw new RangeError("total");
  const q = total / 4n;
  return [q, q, q, total - 3n * q];
}

export const encodeEvidence = (url: string, hash: string) => JSON.stringify({ url, hash });
export function decodeEvidence(evidence: string): { url: string; hash: string } {
  try {
    const v = JSON.parse(evidence);
    if (typeof v?.url === "string" && typeof v?.hash === "string") return { url: v.url, hash: v.hash };
  } catch { /* not ours */ }
  return { url: "", hash: "" };
}

const delivered = (m: TwMilestone) => m.status === MS_STATUS.delivered;

export function deriveStatus(ms: readonly TwMilestone[]): StatusCode {
  assertFour(ms);
  if (ms.some((m) => m.flags.resolved)) return STATUS.refunded;
  if (ms[3].flags.released) return STATUS.completed;
  if (delivered(ms[3])) return STATUS.finals;
  if (ms[2].flags.released) return STATUS.jpg;
  if (ms[1].flags.released) return STATUS.sketchesOk;
  if (delivered(ms[1])) return STATUS.sketches;
  if (ms[0].flags.released) return STATUS.budget;
  return STATUS.created;
}

/** Which user action is allowed now, and by whom. Mirrors the CENAME contract's state machine. */
export function allowedOp(op: UserOp, status: StatusCode, ms: readonly TwMilestone[]): boolean {
  switch (op) {
    case "fund": case "approveBudget": case "approveJpg": return status === STATUS.created;
    case "accept": return status === STATUS.created && ms[0].flags.approved && ms[0].status !== MS_STATUS.accepted;
    case "sketches": return status === STATUS.budget || status === STATUS.sketches;
    case "approveSketches": return status === STATUS.sketches && !ms[1].flags.approved;
    case "jpg": return status === STATUS.sketchesOk;
    case "finals": return status === STATUS.jpg || status === STATUS.finals;
    case "approveFinals": return status === STATUS.finals && !ms[3].flags.approved;
    case "dispute": return (status <= STATUS.jpg || status === STATUS.refunded) && refundableIndexes(ms).length > 0;
  }
}

export const ROLE_OF: Record<UserOp, "collector" | "artist"> = {
  fund: "collector", approveBudget: "collector", approveJpg: "collector", approveSketches: "collector", approveFinals: "collector", dispute: "collector",
  accept: "artist", sketches: "artist", jpg: "artist", finals: "artist",
};

/** Milestones still holding money that a refund can claim back (not released, not already disputed). */
export const refundableIndexes = (ms: readonly TwMilestone[]) => ms.flatMap((m, i) => (!m.flags.released && !m.flags.disputed && !m.flags.resolved ? [i] : []));

/** Steps the CENAME operator signs, derived only from on-chain state, so running them twice is harmless. */
export function operatorSteps(ms: readonly TwMilestone[], certMinted: boolean): OperatorStep[] {
  assertFour(ms);
  const r = ms.map((m) => m.flags.released);
  const ready = (i: number, prev: boolean, statusOk: boolean) => prev && statusOk && ms[i].flags.approved && !r[i] && !ms[i].flags.disputed;
  const steps: OperatorStep[] = [];
  if (ready(0, true, ms[0].status === MS_STATUS.accepted)) steps.push({ kind: "release", index: 0 });
  if (ready(1, r[0], delivered(ms[1]))) steps.push({ kind: "release", index: 1 });
  if (ready(2, r[1], delivered(ms[2]))) steps.push({ kind: "release", index: 2 });
  if (ready(3, r[2], delivered(ms[3]))) steps.push({ kind: "release", index: 3 });
  ms.forEach((m, i) => { if (m.flags.disputed && !m.flags.resolved) steps.push({ kind: "resolve", index: i }); });
  if (r.every(Boolean) && !certMinted) steps.push({ kind: "mint" });
  return steps;
}

/** A refund pays back the disputed milestone minus the fees Trustless Work charges on any payout. */
export function refundAmount(milestoneAmount: number): number {
  const net = milestoneAmount * (1 - (PLATFORM_FEE_PCT + PROTOCOL_FEE_PCT) / 100);
  return Math.floor(net * 1e7) / 1e7;
}

export function toView(rec: TwRecord, ms: readonly TwMilestone[], token: string): CommissionView {
  const amount = (m: TwMilestone) => toStroops(m.amount);
  const sum = (pick: (m: TwMilestone) => boolean) => ms.filter(pick).reduce((a, m) => a + amount(m), 0n);
  const [sk, jpg, fin] = [1, 2, 3].map((i) => decodeEvidence(ms[i].evidence));
  return {
    id: rec.id, collector: rec.collector, artist: rec.artist, token, title: rec.title, brief: rec.brief,
    total: rec.total, released: sum((m) => m.flags.released).toString(), refunded: sum((m) => m.flags.resolved).toString(),
    royalty_bps: rec.royaltyBps, created_at: rec.createdAt, deadline: rec.deadline, status: deriveStatus(ms),
    sketch_url: sk.url, sketch_hash: sk.hash, jpg_url: jpg.url, jpg_hash: jpg.hash, work_url: fin.url, work_hash: fin.hash,
    cert_id: rec.certId ? TW_ID_BASE + rec.certId : 0,
    ext_deadline: rec.extension?.deadline ?? 0, ext_reason: rec.extension?.reason ?? "", extensions: rec.extensions,
    escrow: rec.contractId, txs: rec.txs,
  };
}

function assertFour(ms: readonly TwMilestone[]) {
  if (ms.length !== 4) throw new RangeError("expected four milestones");
}
