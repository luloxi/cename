import { ownProvider } from "./own";
import { trustlessProvider } from "./trustless";
import { TW_ID_BASE, isTrustlessId } from "./mapping";
import { EscrowError } from "./errors";
import type { EscrowProvider } from "./provider";

type EscrowConfig = { provider: "own" | "trustless"; trustlessCertContract: string | null };
type Providers = { active: EscrowProvider; trustless: EscrowProvider | null };

let providers: Promise<Providers> | null = null;
function load(): Promise<Providers> {
  providers ??= fetch("/api/config", { credentials: "same-origin" })
    .then((r) => r.json() as Promise<{ escrow?: EscrowConfig }>)
    .then(({ escrow }) => {
      const trustless = escrow?.trustlessCertContract ? trustlessProvider(escrow.trustlessCertContract) : null;
      return { trustless, active: escrow?.provider === "trustless" && trustless ? trustless : ownProvider };
    })
    .catch(() => ({ active: ownProvider, trustless: null }));
  return providers;
}

/** The provider new commissions use, chosen by the Worker's ESCROW_PROVIDER. Falls back to the own contract. */
const activeEscrow = async () => (await load()).active;

/** Existing commissions keep the provider they were created with, even after the flag is turned off. */
async function forId(id: number): Promise<EscrowProvider> {
  if (!isTrustlessId(id)) return ownProvider;
  const { trustless } = await load();
  if (!trustless) throw new EscrowError("not_configured");
  return trustless;
}

export const escrow = {
  /** Newest commission ids across both providers, newest provider first. */
  recentIds: async (limit: number) => {
    const down = (top: number, floor: number) => Array.from({ length: Math.max(0, Math.min(top - floor, limit)) }, (_, i) => top - i);
    const { trustless } = await load();
    const tw = trustless ? down(await trustless.count(), TW_ID_BASE) : [];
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
