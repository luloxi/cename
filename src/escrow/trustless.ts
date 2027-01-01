import { readOn, invokeOn, str, u32, fixHost, type Certificate, type Commission, type Signer } from "../stellar";
import { EscrowError, isEscrowErrorCode } from "./errors";
import { TW_ID_BASE, type CommissionView, type TxLabel, type UserOp } from "./mapping";
import type { EscrowProvider, TxResult } from "./provider";

type Submitted = { id: number; hash: string; steps: { label: TxLabel; hash: string }[] };

async function call<T>(path: string, body?: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`/api/escrow/tw${path}`, body === undefined ? { credentials: "same-origin" } : {
      method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
    });
  } catch {
    throw new EscrowError("provider_unavailable");
  }
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new EscrowError(isEscrowErrorCode(j.error) ? j.error : "provider_unavailable", j.detail);
  return j as T;
}

async function signAndSubmit(s: Signer, xdr: string): Promise<Submitted> {
  if (s.kind === "passkey" && s.submit) return (await s.submit(xdr, true)) as unknown as Submitted;
  return call<Submitted>("/submit", { xdr: await s.sign(xdr) });
}
async function userOp(s: Signer, id: number, op: UserOp, extra: Record<string, string> = {}): Promise<TxResult> {
  const { xdr } = await call<{ xdr: string | null }>(`/${id}/build`, { op, signer: s.address, ...extra });
  if (!xdr) throw new EscrowError("bad_state", op);
  const r = await signAndSubmit(s, xdr);
  return { hash: r.steps.at(-1)?.hash ?? r.hash, value: null };
}
async function extension(s: Signer, id: number, op: "request" | "accept" | "reject", newDeadline = 0, reason = ""): Promise<TxResult> {
  const message = `CENAME extension\n${id}\n${op}\n${newDeadline || ""}`;
  const signature = s.kind === "embedded" || s.kind === "passkey" ? undefined : await s.signMessage(message);
  await call(`/${id}/extension`, { op, signer: s.address, newDeadline: newDeadline || undefined, reason: reason || undefined, signature });
  return { hash: "", value: null };
}

const fromView = (v: CommissionView): Commission => ({
  ...v, total: BigInt(v.total), released: BigInt(v.released), refunded: BigInt(v.refunded),
  created_at: BigInt(v.created_at), deadline: BigInt(v.deadline), ext_deadline: BigInt(v.ext_deadline),
});
const certIndex = (id: number) => {
  if (id <= TW_ID_BASE) throw new EscrowError("not_found");
  return id - TW_ID_BASE;
};

export function trustlessProvider(certContract: string): EscrowProvider {
  return {
    name: "trustless",
    certContract,
    count: async () => (await call<{ count: number }>("/count")).count,
    recentIds: async (limit) => {
      const { count, ids } = await call<{ count: number; ids?: number[] }>("/count");
      if (Array.isArray(ids)) return ids.slice(0, limit);
      return Array.from({ length: Math.max(0, Math.min(count - TW_ID_BASE, limit)) }, (_, i) => count - i);
    },
    get: async (id) => { const c = fromView(await call<CommissionView>(`/${id}`)); return { ...c, work_url: fixHost(c.work_url), sketch_url: fixHost(c.sketch_url), jpg_url: fixHost(c.jpg_url) }; },
    certificate: async (id) => {
      const c = (await readOn(certContract, "certificate", u32(certIndex(id)))) as Certificate;
      return { ...c, id, work_url: fixHost(c.work_url) };
    },
    create: async (s, p) => {
      const idem = crypto.randomUUID();
      const body = { signer: s.address, artist: p.artist, title: p.title, brief: p.brief, total: p.total.toString(), royaltyBps: p.royaltyBps, deadlineSecs: p.deadlineSecs, idem, ...(p.quoteId ? { slug: p.slug, typeId: p.typeId, quoteId: p.quoteId } : {}) };
      p.onStep?.("deploy");
      const { id, xdr } = await call<{ id: number; xdr: string | null }>("", body);
      if (xdr) await signAndSubmit(s, xdr);
      let last = "";
      for (let i = 0; i < 3; i++) {
        const next = await call<{ xdr: string | null; op?: UserOp | null }>(`/${id}/build`, { op: "setup", signer: s.address });
        if (!next.xdr) break;
        if (next.op === "fund" || next.op === "approveBudget" || next.op === "approveJpg") p.onStep?.(next.op);
        last = (await signAndSubmit(s, next.xdr)).hash;
        if (next.op === "approveJpg") break;
      }
      return { hash: last, value: id };
    },
    accept: (s, id) => userOp(s, id, "accept"),
    submitSketches: (s, id, url, hash) => userOp(s, id, "sketches", { url, hash }),
    approveSketches: (s, id) => userOp(s, id, "approveSketches"),
    deliverJpg: (s, id, url, hash) => userOp(s, id, "jpg", { url, hash }),
    deliverFinals: (s, id, url, hash) => userOp(s, id, "finals", { url, hash }),
    approve: (s, id) => userOp(s, id, "approveFinals"),
    refund: async (s, id) => {
      let last: TxResult = { hash: "", value: null };
      for (let i = 0; i < 4; i++) {
        try { last = await userOp(s, id, "dispute"); } catch (e) { if (EscrowError.is(e) && e.code === "bad_state" && last.hash) break; throw e; }
      }
      return last;
    },
    requestExtension: (s, id, d, reason) => extension(s, id, "request", d, reason),
    acceptExtension: (s, id) => extension(s, id, "accept"),
    rejectExtension: (s, id) => extension(s, id, "reject"),
    setRegistry: async (s, certId, reg) => {
      const r = await invokeOn(certContract, s, "set_registry", u32(certIndex(certId)), str(reg));
      return { hash: r.hash, value: null };
    },
  };
}
