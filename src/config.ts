export const NETWORK: "testnet" | "mainnet" = "testnet";
export const NETWORK_PASSPHRASE = "Test SDF Network ; September 2015";
export const RPC_URL = "https://soroban-testnet.stellar.org";
export const HORIZON_URL = "https://horizon-testnet.stellar.org";
export const CONTRACT_ID = "CBPHVBAW4A5AA2XFEBQNJSDUX4CRBY4T5DM3V6LB2CXJVV34JSMUEGPP";
export const CONTRACT_V2 = "CBJLM7FSP54F7OLRDOSLYD3PLXDGBCAQLL374IUJQ2BRVOWJIKANFMM2";
export const CONTRACT_V1 = "CCYULRO4ML6VUOCTYGPDIGJV6FDUO2X7U5LTVDMFRSH26NTIHIUKFZBV";
export const USDC_SAC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
export const USDC_ISSUER = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
export const EXPERT = "https://stellar.expert/explorer/testnet";
export const txLink = (h: string) => `${EXPERT}/tx/${h}`;
export const accLink = (a: string) => `${EXPERT}/${a.startsWith("C") ? "contract" : "account"}/${a}`;

export const ESCROW_PROVIDER: "cename" | "trustless" = "cename";

export const FAUCET_MIN_LOAD_USDC = 200;
export const FAUCET_LOAD_COMMISSIONS = 3;
export const FAUCET_LOAD_ROUND_USDC = 10;
export const FAUCET_HIGHEST_PUBLISHED_PRICE_USDC = 44;
export const FAUCET_REFILL_CAP_MULTIPLE = 2.5;

export function faucetLoadFromMaxPrice(maxPriceUsdc: number): number {
  const raw = Math.max(FAUCET_MIN_LOAD_USDC, FAUCET_LOAD_COMMISSIONS * maxPriceUsdc);
  return Math.ceil(raw / FAUCET_LOAD_ROUND_USDC) * FAUCET_LOAD_ROUND_USDC;
}

export const FAUCET_LOAD_USDC = faucetLoadFromMaxPrice(FAUCET_HIGHEST_PUBLISHED_PRICE_USDC);
export const FAUCET_MAX_BALANCE_USDC = FAUCET_LOAD_USDC * FAUCET_REFILL_CAP_MULTIPLE;

export const priceCeiling = (network: "testnet" | "mainnet", testnetUsdc: number): number | null => (network === "testnet" ? testnetUsdc : null);
export const MAX_PRICE_USDC = priceCeiling(NETWORK, FAUCET_LOAD_USDC);
export const MAX_DONATION_USDC = priceCeiling(NETWORK, 50);

export const DEMO_VIDEO_URL = "/media/demo/cename-demo.mp4";
export const DEMO_VIDEO_POSTER = "/media/demo/cename-demo.jpg";
export const DEMO_VIDEO_YOUTUBE = "https://youtu.be/qWXaRewjv10";
export const CAL_URL = "https://cal.com/lulox/30min";

