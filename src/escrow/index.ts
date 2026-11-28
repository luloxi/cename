import { ownProvider } from "./own";
import { trustlessProvider } from "./trustless";
import { TW_ID_BASE, isTrustlessId } from "./mapping";
import type { EscrowProvider } from "./provider";

type EscrowConfig = { provider: "own" | "trustless"; certContract: string };

let configured: Promise<EscrowProvider> | null = null;
let trustless: EscrowProvider | null = null;

/** The provider new commissions use, chosen by the Worker's ESCROW_PROVIDER. Falls back to the own contract. */
export function activeEscrow(): Promise<EscrowProvider> {
  configured ??= fetch("/api/config", { credentials: "same-origin" })
    .then((r) => r.json() as Promise<{ escrow?: EscrowConfig }>)
    .then(({ escrow }) => {
      if (escrow?.provider !== "trustless" || !escrow.certContract) return ownProvider;
      trustless = trustlessProvider(escrow.certContract);
      return trustless;
    })
    .catch(() => ownProvider);
  return configured;
}

/** Existing commissions keep the provider they were created with: ids above TW_ID_BASE are Trustless Work. */
async function forId(id: number): Promise<EscrowProvider> {
  const active = await activeEscrow();
  if (!isTrustlessId(id)) return ownProvider;
  return trustless ?? active;
}

export const escrow = {
  provider: activeEscrow,
  /** Newest commission ids across both providers, newest provider first. */
  recentIds: async (limit: number) => {
    const active = await activeEscrow();
    const down = (top: number, floor: number) => Array.from({ length: Math.max(0, Math.min(top - floor, limit)) }, (_, i) => top - i);
    const tw = active.name === "trustless" ? down(await active.count(), TW_ID_BASE) : [];
    return [...tw, ...down(await ownProvider.count(), 0)].slice(0, limit);
  },
  certContract: async (certId: number) => (await forId(certId)).certContract,
  get: async (id: number) => (await forId(id)).get(id),
  certificate: async (id: number) => (await forId(id)).certificate(id),
  create: async (...a: Parameters<EscrowProvider["create"]>) => (await activeEscrow()).create(...a),
  accept: async (...a: Parameters<EscrowProvider["accept"]>) => (await forId(a[1])).accept(...a),
  submitSketches: async (...a: Parameters<EscrowProvider["submitSketches"]>) => (await forId(a[1])).submitSketches(...a),
  approveSketches: async (...a: Parameters<EscrowProvider["approveSketches"]>) => (await forId(a[1])).approveSketches(...a),
  deliverJpg: async (...a: Parameters<EscrowProvider["deliverJpg"]>) => (await forId(a[1])).deliverJpg(...a),
  deliverFinals: async (...a: Parameters<EscrowProvider["deliverFinals"]>) => (await forId(a[1])).deliverFinals(...a),
  approve: async (...a: Parameters<EscrowProvider["approve"]>) => (await forId(a[1])).approve(...a),
  refund: async (...a: Parameters<EscrowProvider["refund"]>) => (await forId(a[1])).refund(...a),
  requestExtension: async (...a: Parameters<EscrowProvider["requestExtension"]>) => (await forId(a[1])).requestExtension(...a),
  acceptExtension: async (...a: Parameters<EscrowProvider["acceptExtension"]>) => (await forId(a[1])).acceptExtension(...a),
  rejectExtension: async (...a: Parameters<EscrowProvider["rejectExtension"]>) => (await forId(a[1])).rejectExtension(...a),
  setRegistry: async (...a: Parameters<EscrowProvider["setRegistry"]>) => (await forId(a[1])).setRegistry(...a),
};
export type { EscrowProvider, TxResult, CreateParams } from "./provider";
export { EscrowError } from "./errors";
