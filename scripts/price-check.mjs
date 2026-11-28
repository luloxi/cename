// Server-side price check: an embedded account cannot sign a commission whose price/royalty isn't one of the artist's published types.
import { Account, Address, Contract, Networks, TransactionBuilder, nativeToScVal } from "@stellar/stellar-sdk";
const BASE = process.env.BASE || "http://localhost:8788";
const CONTRACT = "CBPHVBAW4A5AA2XFEBQNJSDUX4CRBY4T5DM3V6LB2CXJVV34JSMUEGPP", USDC_SAC = process.env.USDC_SAC;
const KATHO = "GBERSRTDSH3DKRFHKZ7JJ4UW6DPURJ7H4RTWY4URLABYMBGRIE2BYVQP";
const u = "prueba_price_" + Date.now().toString(36).slice(-6);
const r = await fetch(BASE + "/api/auth/password", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: u, password: "clave-de-prueba-123", mode: "signup" }) });
const cookie = r.headers.get("set-cookie").split(";")[0]; const { address } = await r.json();
const tx = (total, bps) => new TransactionBuilder(new Account(address, "1"), { fee: "100", networkPassphrase: Networks.TESTNET })
  .addOperation(new Contract(CONTRACT).call("create", new Address(address).toScVal(), new Address(KATHO).toScVal(), new Address(USDC_SAC).toScVal(),
    nativeToScVal("t", { type: "string" }), nativeToScVal("b", { type: "string" }), nativeToScVal(BigInt(total), { type: "i128" }), nativeToScVal(86400n, { type: "u64" }), nativeToScVal(bps, { type: "u32" })))
  .setTimeout(60).build().toXDR();
const sign = async (x) => { const q = await fetch(BASE + "/api/wallet/sign", { method: "POST", headers: { "content-type": "application/json", cookie }, body: JSON.stringify({ xdr: x }) }); return [q.status, (await q.json()).error || "signed"]; };
const out = {
  wrongPrice_1usd: await sign(tx(1e7, 500)),
  oldPrice_2usd: await sign(tx(2e7, 500)),
  rightPrice_5usd_5pct: await sign(tx(5e7, 500)),
  rightPrice_wrongRoyalty: await sign(tx(5e7, 1500)),
  lienzo_40usd_15pct: await sign(tx(40e7, 1500)),
};
console.log(JSON.stringify(out));
