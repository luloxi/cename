import * as S from "../stellar";
import { CONTRACT_ID } from "../config";
import type { EscrowProvider } from "./provider";

const done = async (p: Promise<{ hash: string }>) => ({ hash: (await p).hash, value: null });

/** The CENAME Soroban contract: escrow, milestones and certificate in one contract. */
export const ownProvider: EscrowProvider = {
  name: "own",
  certContract: CONTRACT_ID,
  count: S.getCount,
  get: S.getCommission,
  certificate: S.getCertificate,
  create: async (s, p) => { const r = await S.createCommission(s, p); return { hash: r.hash, value: Number(r.value) }; },
  accept: (s, id) => done(S.accept(s, id)),
  submitSketches: (s, id, url, hash) => done(S.submitSketches(s, id, url, hash)),
  approveSketches: (s, id) => done(S.approveSketches(s, id)),
  deliverJpg: (s, id, url, hash) => done(S.deliverJpg(s, id, url, hash)),
  deliverFinals: (s, id, url, hash) => done(S.deliverFinals(s, id, url, hash)),
  approve: (s, id) => done(S.approve(s, id)),
  refund: (s, id) => done(S.refund(s, id)),
  requestExtension: (s, id, d, reason) => done(S.requestExtension(s, id, d, reason)),
  acceptExtension: (s, id) => done(S.acceptExtension(s, id)),
  rejectExtension: (s, id) => done(S.rejectExtension(s, id)),
  setRegistry: (s, certId, reg) => done(S.setRegistry(s, certId, reg)),
};
