import { test } from "node:test";
import assert from "node:assert/strict";
import { Account, Asset, Contract, FeeBumpTransaction, Keypair, Networks, Operation, TransactionBuilder, nativeToScVal } from "@stellar/stellar-sdk";
import { checkSponsorable, feeBump, MAX_INNER_FEE } from "./paymaster.ts";
import { CONTRACT_ID, USDC_ISSUER } from "../src/config.ts";

const user = Keypair.random();
const USDC = new Asset("USDC", USDC_ISSUER);
const allowed = new Set([CONTRACT_ID]);
const build = (op: any, fee = "1000", sign = true) => {
  const tx = new TransactionBuilder(new Account(user.publicKey(), "1"), { fee, networkPassphrase: Networks.TESTNET }).addOperation(op).setTimeout(60).build();
  if (sign) tx.sign(user);
  return tx;
};

test("sponsors a signed USDC trustline", () => {
  assert.equal(checkSponsorable(build(Operation.changeTrust({ asset: USDC })).toXDR(), allowed).ok, true);
});
test("sponsors a signed USDC payment", () => {
  assert.equal(checkSponsorable(build(Operation.payment({ destination: Keypair.random().publicKey(), asset: USDC, amount: "1" })).toXDR(), allowed).ok, true);
});
test("sponsors a call to the CENAME contract", () => {
  assert.equal(checkSponsorable(build(new Contract(CONTRACT_ID).call("accept", nativeToScVal(1, { type: "u32" })), "100000").toXDR(), allowed).ok, true);
});
test("rejects calls to foreign contracts", () => {
  const c = checkSponsorable(build(new Contract("CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC").call("x"), "100000").toXDR(), allowed);
  assert.deepEqual(c, { ok: false, why: "contract" });
});
test("rejects XLM payments, merges, unsigned, high fees and garbage", () => {
  assert.equal((checkSponsorable(build(Operation.payment({ destination: Keypair.random().publicKey(), asset: Asset.native(), amount: "1" })).toXDR(), allowed) as any).why, "asset");
  assert.equal((checkSponsorable(build(Operation.accountMerge({ destination: Keypair.random().publicKey() })).toXDR(), allowed) as any).why, "op_type");
  assert.equal((checkSponsorable(build(Operation.changeTrust({ asset: USDC }), "1000", false).toXDR(), allowed) as any).why, "unsigned");
  assert.equal((checkSponsorable(build(Operation.changeTrust({ asset: USDC }), String(MAX_INNER_FEE + 1)).toXDR(), allowed) as any).why, "fee_too_high");
  assert.equal((checkSponsorable("AAAA", allowed) as any).why, "bad_xdr");
});
test("rejects fee bumps (no sponsoring a sponsor)", () => {
  const sponsor = Keypair.random();
  const fb = feeBump(sponsor, build(Operation.changeTrust({ asset: USDC })) as any);
  assert.ok(fb instanceof FeeBumpTransaction);
  assert.equal(fb.feeSource, sponsor.publicKey());
  assert.equal((checkSponsorable(fb.toXDR(), allowed) as any).why, "fee_bump");
});
