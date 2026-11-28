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
