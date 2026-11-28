export const NETWORK_PASSPHRASE = "Test SDF Network ; September 2015";
export const RPC_URL = "https://soroban-testnet.stellar.org";
export const HORIZON_URL = "https://horizon-testnet.stellar.org";
// v2 contract (4 milestones of 25%). The v1 contract CCYULRO4…KFZBV keeps serving the v3 site.
export const CONTRACT_ID = "CBJLM7FSP54F7OLRDOSLYD3PLXDGBCAQLL374IUJQ2BRVOWJIKANFMM2";
export const CONTRACT_V1 = "CCYULRO4ML6VUOCTYGPDIGJV6FDUO2X7U5LTVDMFRSH26NTIHIUKFZBV";
export const USDC_SAC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
export const USDC_ISSUER = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
export const EXPERT = "https://stellar.expert/explorer/testnet";
export const txLink = (h: string) => `${EXPERT}/tx/${h}`;
export const accLink = (a: string) => `${EXPERT}/${a.startsWith("C") ? "contract" : "account"}/${a}`;
