// Testnet only: add a USDC trustline and buy testnet USDC with XLM on the testnet DEX.
// Usage: SECRET=S... node scripts/get-usdc.mjs <amountUSDC>
import { Horizon, Keypair, Asset, TransactionBuilder, Operation, Networks } from "@stellar/stellar-sdk";
const server = new Horizon.Server("https://horizon-testnet.stellar.org");
const USDC = new Asset("USDC", "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5");
const kp = Keypair.fromSecret(process.env.SECRET);
const amount = process.argv[2] || "50";
const acc = await server.loadAccount(kp.publicKey());
const has = acc.balances.some((b) => b.asset_code === "USDC" && b.asset_issuer === USDC.issuer);
const tb = new TransactionBuilder(acc, { fee: "1000", networkPassphrase: Networks.TESTNET }).setTimeout(60);
if (!has) tb.addOperation(Operation.changeTrust({ asset: USDC }));
tb.addOperation(Operation.pathPaymentStrictReceive({ sendAsset: Asset.native(), sendMax: String(Number(amount) * 4), destination: kp.publicKey(), destAsset: USDC, destAmount: amount, path: [] }));
const tx = tb.build(); tx.sign(kp);
const r = await server.submitTransaction(tx);
console.log(kp.publicKey(), "tx", r.hash);
