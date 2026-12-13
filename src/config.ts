/** Network this build runs on. The endpoints, contract ids and USDC issuer below are testnet's; a mainnet build changes them together with this. */
export const NETWORK: "testnet" | "mainnet" = "testnet";
export const NETWORK_PASSPHRASE = "Test SDF Network ; September 2015";
export const RPC_URL = "https://soroban-testnet.stellar.org";
export const HORIZON_URL = "https://horizon-testnet.stellar.org";
// v3 contract: 4 milestones of 25% + official extensions. Older deployments: v2 CBJLM7FS…NFMM2 (4 milestones, no extensions), v1 CCYULRO4…KFZBV (v3 site).
export const CONTRACT_ID = "CBPHVBAW4A5AA2XFEBQNJSDUX4CRBY4T5DM3V6LB2CXJVV34JSMUEGPP";
export const CONTRACT_V2 = "CBJLM7FSP54F7OLRDOSLYD3PLXDGBCAQLL374IUJQ2BRVOWJIKANFMM2";
export const CONTRACT_V1 = "CCYULRO4ML6VUOCTYGPDIGJV6FDUO2X7U5LTVDMFRSH26NTIHIUKFZBV";
export const USDC_SAC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
export const USDC_ISSUER = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
export const EXPERT = "https://stellar.expert/explorer/testnet";
export const txLink = (h: string) => `${EXPERT}/tx/${h}`;
export const accLink = (a: string) => `${EXPERT}/${a.startsWith("C") ? "contract" : "account"}/${a}`;

/** Active escrow. "cename" is the on-chain contract (extensions included). "trustless" would be Trustless Work, which this build does not wire and which has no official extensions here. */
export const ESCROW_PROVIDER: "cename" | "trustless" = "cename";

/** Floor for one testnet faucet / guest load, in USDC. */
export const FAUCET_MIN_LOAD_USDC = 200;
/** A load should cover this many commissions at the highest published price. */
export const FAUCET_LOAD_COMMISSIONS = 3;
/** Round the computed load up to this many USDC, so the amount stays a clean figure. */
export const FAUCET_LOAD_ROUND_USDC = 10;
/**
 * Highest published commission price, in USDC, read from KV (read-only) on 2026-11-28.
 * Only live artist profile: kathonejo (boceto US$ 44, lienzo 40, digital 25, retrato 17).
 * Trial profiles (prueba*) were ignored.
 */
export const FAUCET_HIGHEST_PUBLISHED_PRICE_USDC = 44;
/** Don't refill once the account already holds this many loads (the original cap was 50 against a load of 20). */
export const FAUCET_REFILL_CAP_MULTIPLE = 2.5;

export function faucetLoadFromMaxPrice(maxPriceUsdc: number): number {
  const raw = Math.max(FAUCET_MIN_LOAD_USDC, FAUCET_LOAD_COMMISSIONS * maxPriceUsdc);
  return Math.ceil(raw / FAUCET_LOAD_ROUND_USDC) * FAUCET_LOAD_ROUND_USDC;
}

/** One testnet faucet / guest load, in USDC: max(min load, commissions × highest price), rounded up. */
export const FAUCET_LOAD_USDC = faucetLoadFromMaxPrice(FAUCET_HIGHEST_PUBLISHED_PRICE_USDC);
/** Refuse a refill at or above this testnet USDC balance. */
export const FAUCET_MAX_BALANCE_USDC = FAUCET_LOAD_USDC * FAUCET_REFILL_CAP_MULTIPLE;

/** Ceilings on prices exist only on testnet, where they keep a test commission payable from one faucet load. Mainnet: no ceiling (null). */
export const priceCeiling = (network: "testnet" | "mainnet", testnetUsdc: number): number | null => (network === "testnet" ? testnetUsdc : null);
/** Highest commission price an artist can set (USDC), or null for none. */
export const MAX_PRICE_USDC = priceCeiling(NETWORK, FAUCET_LOAD_USDC);
/** Highest suggested donation (USDC), or null for none. */
export const MAX_DONATION_USDC = priceCeiling(NETWORK, 50);

/** Landing demo video, served from R2 at /media/…. Empty string hides the section. */
export const DEMO_VIDEO_URL = "/media/demo/cename-demo.mp4";
/** Lightweight poster (not the mp4). Empty string skips the poster attribute. */
export const DEMO_VIDEO_POSTER = "/media/demo/cename-demo.jpg";
/** Optional “watch on YouTube” link under the player. Empty string hides it. */
export const DEMO_VIDEO_YOUTUBE = "https://youtu.be/qWXaRewjv10";
/** Public booking link for the video-call CTAs (footer, newsletter modal). */
export const CAL_URL = "https://cal.com/lulox/30min";

