#!/usr/bin/env node
// Testnet-only. Creates two ephemeral accounts, leaves them with no spendable XLM,
// and runs create + accept through staging's /api/gas/submit (OpenZeppelin Channels).
// Does not print secrets. Does not touch production.
import {
  Account, Address, Asset, BASE_FEE, Contract, Horizon, Keypair, Networks, Operation, TransactionBuilder,
  authorizeEntry, inspectAuthEntry, nativeToScVal, rpc, scValToNative, xdr,
} from "@stellar/stellar-sdk";

const STAGING = "https://cename-staging.lucianoolivabianco.workers.dev";
const RPC_URL = "https://soroban-testnet.stellar.org";
const HORIZON_URL = "https://horizon-testnet.stellar.org";
const NETWORK = Networks.TESTNET;
const CONTRACT_ID = "CBPHVBAW4A5AA2XFEBQNJSDUX4CRBY4T5DM3V6LB2CXJVV34JSMUEGPP";
const USDC_SAC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
const USDC_ISSUER = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
const READER = "GACCLHPYOUDSE762U3NU2XCPQE27EVNVVS7PQIOSZAUT75ZRJFNW7ZFA";
const USDC = new Asset("USDC", USDC_ISSUER);
const server = new rpc.Server(RPC_URL);
const horizon = new Horizon.Server(HORIZON_URL);
const contract = new Contract(CONTRACT_ID);
const addr = (a) => new Address(a).toScVal();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function friendbot(a) {
  const r = await fetch(`https://friendbot.stellar.org/?addr=${a}`);
  if (!r.ok && r.status !== 400) throw new Error(`friendbot ${r.status}`);
}

async function waitAccount(a) {
  for (let i = 0; i < 20; i++) {
    try { return await horizon.loadAccount(a); } catch { await sleep(1000); }
  }
  throw new Error("account missing");
}

async function trustline(kp) {
  const acc = await horizon.loadAccount(kp.publicKey());
  if (acc.balances.some((x) => x.asset_code === "USDC" && x.asset_issuer === USDC_ISSUER)) return;
  const tx = new TransactionBuilder(acc, { fee: "1000", networkPassphrase: NETWORK })
    .addOperation(Operation.changeTrust({ asset: USDC })).setTimeout(30).build();
  tx.sign(kp);
  await horizon.submitTransaction(tx);
}

async function faucet(a) {
  const r = await fetch(`${STAGING}/api/faucet`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address: a }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`faucet ${r.status} ${j.error || ""}`);
  return j.hash;
}

async function nativeBalance(a) {
  const acc = await horizon.loadAccount(a);
  return Number(acc.balances.find((b) => b.asset_type === "native").balance);
}

async function drain(kp, sink) {
  const ledgers = await fetch(`${HORIZON_URL}/ledgers?limit=1&order=desc`).then((r) => r.json());
  const base = Number(ledgers._embedded.records[0].base_reserve_in_stroops) / 1e7;
  const acc = await horizon.loadAccount(kp.publicKey());
  const native = Number(acc.balances.find((b) => b.asset_type === "native").balance);
  const min = (2 + acc.subentry_count) * base;
  const send = Math.floor((native - min - 0.0002) * 1e7) / 1e7;
  if (send <= 0) return { sent: 0, left: native };
  const fresh = await horizon.loadAccount(kp.publicKey());
  const tx = new TransactionBuilder(fresh, { fee: "1000", networkPassphrase: NETWORK })
    .addOperation(Operation.payment({ destination: sink, asset: Asset.native(), amount: send.toFixed(7) }))
    .setTimeout(30).build();
  tx.sign(kp);
  await horizon.submitTransaction(tx);
  return { sent: send, left: await nativeBalance(kp.publicKey()) };
}

async function signAuths(kp, entries, validUntil) {
  const out = [];
  for (const entry of entries) {
    const info = inspectAuthEntry(entry);
    if (info.address === kp.publicKey() && !info.signed) {
      out.push((await authorizeEntry(entry, kp, validUntil, NETWORK)).toXDR("base64"));
    } else {
      out.push(entry.toXDR("base64"));
    }
  }
  return out;
}

async function submit(func, auth) {
  const r = await fetch(`${STAGING}/api/gas/submit`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ func, auth }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.hash) throw new Error(`gas ${r.status} ${j.error || JSON.stringify(j)}`);
  return j.hash;
}

async function waitTx(hash) {
  for (let i = 0; i < 40; i++) {
    await sleep(1500);
    const r = await server.getTransaction(hash);
    if (r.status === "SUCCESS") return r;
    if (r.status === "FAILED") throw new Error(`tx failed ${hash}`);
  }
  throw new Error(`tx slow ${hash}`);
}

async function invoke(kp, method, args) {
  const built = new TransactionBuilder(new Account(READER, "0"), { fee: BASE_FEE, networkPassphrase: NETWORK })
    .addOperation(contract.call(method, ...args)).setTimeout(30).build();
  const sim = await server.simulateTransaction(built);
  if (rpc.Api.isSimulationError(sim)) throw new Error(String(sim.error));
  const validUntil = Number(sim.latestLedger || 0) + 100;
  const func = built.operations[0].func.toXDR("base64");
  const auth = await signAuths(kp, sim.result?.auth ?? [], validUntil);
  const hash = await submit(func, auth);
  const got = await waitTx(hash);
  return { hash, value: got.returnValue ? scValToNative(got.returnValue) : null };
}

async function txSource(hash) {
  const j = await fetch(`${HORIZON_URL}/transactions/${hash}`).then((r) => r.json());
  return { source: j.source_account, feeAccount: j.fee_account, feeCharged: j.fee_charged };
}

const collector = Keypair.random();
const artist = Keypair.random();
const sink = Keypair.random();

console.log("accounts", { collector: collector.publicKey(), artist: artist.publicKey() });

const cfg = await fetch(`${STAGING}/api/config`).then((r) => r.json());
console.log("staging gas flag", cfg.gas);
if (cfg.gas !== "channels") throw new Error("staging gas flag is off");

await Promise.all([friendbot(collector.publicKey()), friendbot(artist.publicKey()), friendbot(sink.publicKey())]);
await Promise.all([waitAccount(collector.publicKey()), waitAccount(artist.publicKey()), waitAccount(sink.publicKey())]);
await Promise.all([trustline(collector), trustline(artist)]);
await faucet(collector.publicKey());
for (let i = 0; i < 15; i++) {
  try {
    const acc = await horizon.loadAccount(collector.publicKey());
    const b = acc.balances.find((x) => x.asset_code === "USDC" && x.asset_issuer === USDC_ISSUER);
    if (b && Number(b.balance) >= 1) break;
  } catch {}
  await sleep(1000);
}
const drainedC = await drain(collector, sink.publicKey());
const drainedA = await drain(artist, sink.publicKey());
console.log("xlm after drain", { collector: drainedC, artist: drainedA });

const created = await invoke(collector, "create", [
  addr(collector.publicKey()), addr(artist.publicKey()), addr(USDC_SAC),
  nativeToScVal("Ensayo gas Channels", { type: "string" }),
  nativeToScVal("Prueba de fee sponsorship en staging", { type: "string" }),
  nativeToScVal(BigInt(2 * 1e7), { type: "i128" }),
  nativeToScVal(BigInt(7 * 86400), { type: "u64" }),
  nativeToScVal(1000, { type: "u32" }),
]);
const id = Number(created.value);
const accepted = await invoke(artist, "accept", [nativeToScVal(id, { type: "u32" })]);
const srcC = await txSource(created.hash);
const srcA = await txSource(accepted.hash);
const out = {
  commissionId: id,
  create: { hash: created.hash, ...srcC },
  accept: { hash: accepted.hash, ...srcA },
  collector: collector.publicKey(),
  artist: artist.publicKey(),
  collectorXlm: drainedC.left,
  artistXlm: drainedA.left,
  collectorIsSource: srcC.source === collector.publicKey() || srcC.feeAccount === collector.publicKey(),
  artistIsSource: srcA.source === artist.publicKey() || srcA.feeAccount === artist.publicKey(),
};
console.log(JSON.stringify(out, null, 2));
if (out.collectorIsSource || out.artistIsSource) throw new Error("user account paid the fee");
