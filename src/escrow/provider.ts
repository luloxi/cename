import type { Certificate, Commission, Signer } from "../stellar";

export type TxResult<T = null> = { hash: string; value: T };
export type CreateStep = "deploy" | "fund" | "approveBudget" | "approveJpg";
export type CreateParams = { artist: string; title: string; brief: string; total: bigint; deadlineSecs: number; royaltyBps: number; slug?: string; typeId?: string; quoteId?: string; onStep?: (step: CreateStep) => void };

export interface EscrowProvider {
  readonly name: "own" | "trustless";
  readonly certContract: string;
  count(): Promise<number>;
  recentIds?(limit: number): Promise<number[]>;
  get(id: number): Promise<Commission>;
  certificate(id: number): Promise<Certificate>;
  create(s: Signer, p: CreateParams): Promise<TxResult<number>>;
  accept(s: Signer, id: number): Promise<TxResult>;
  submitSketches(s: Signer, id: number, url: string, hash: string): Promise<TxResult>;
  approveSketches(s: Signer, id: number): Promise<TxResult>;
  deliverJpg(s: Signer, id: number, url: string, hash: string): Promise<TxResult>;
  deliverFinals(s: Signer, id: number, url: string, hash: string): Promise<TxResult>;
  approve(s: Signer, id: number): Promise<TxResult>;
  refund(s: Signer, id: number): Promise<TxResult>;
  requestExtension(s: Signer, id: number, newDeadline: number, reason: string): Promise<TxResult>;
  acceptExtension(s: Signer, id: number): Promise<TxResult>;
  rejectExtension(s: Signer, id: number): Promise<TxResult>;
  setRegistry(s: Signer, certId: number, registry: string): Promise<TxResult>;
}
