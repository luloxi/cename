import { test } from "node:test";
import assert from "node:assert/strict";
import { deployedContractId } from "./deployId.ts";

const ID = "CCWUN4KXWFSW4QE7Z3FKYFOGZ5F6S57FEFRSGOXXOO3S23YON74UFPDY";

test("reads the contract id when deploy returns it as a string", () => {
  assert.equal(deployedContractId(ID), ID);
});
test("reads the contract id when deploy returns [contractId, escrow]", () => {
  assert.equal(deployedContractId([ID, { engagement_id: "cename-100009", milestones: [] }]), ID);
});
test("rejects missing or invalid return values", () => {
  assert.equal(deployedContractId(null), undefined);
  assert.equal(deployedContractId([]), undefined);
  assert.equal(deployedContractId([{ engagement_id: "x" }, ID]), undefined);
  assert.equal(deployedContractId("GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5"), undefined);
});
