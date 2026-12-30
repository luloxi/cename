import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MS_STATUS, PLATFORM_FEE_PCT, PROTOCOL_FEE_PCT, STATUS, allowedOp, decodeEvidence, deriveStatus, encodeEvidence, isTrustlessId, operatorSteps,
  refundAmount, refundableIndexes, splitQuarters, toStroops, toView, type TwMilestone, type TwRecord,
} from "./mapping.ts";

const ms = (patch: Partial<Record<0 | 1 | 2 | 3, Partial<Omit<TwMilestone, "flags">> & { flags?: Partial<TwMilestone["flags"]> }>> = {}): TwMilestone[] =>
  [0, 1, 2, 3].map((i) => {
    const p = patch[i as 0] ?? {};
    return {
      description: `m${i}`, amount: 1.25, status: MS_STATUS.pending, evidence: "", receiver: "GART", ...p,
      flags: { approved: false, released: false, disputed: false, resolved: false, ...p.flags },
    };
  });
const funded = { 0: { flags: { approved: true } }, 2: { flags: { approved: true } } } as const;

test("quarters keep the remainder in the last milestone", () => {
  assert.deepEqual(splitQuarters(10n), [2n, 2n, 2n, 4n]);
  assert.deepEqual(splitQuarters(50_000_000n), [12_500_000n, 12_500_000n, 12_500_000n, 12_500_000n]);
  assert.throws(() => splitQuarters(0n));
});

test("amounts convert to stroops without float drift", () => {
  assert.equal(toStroops(1.25), 12_500_000n);
  assert.equal(toStroops(0.1 + 0.2), 3_000_000n);
  assert.throws(() => toStroops(-1));
});

test("ids above the base belong to Trustless Work", () => {
  assert.equal(isTrustlessId(42), false);
  assert.equal(isTrustlessId(100_001), true);
});

test("status follows the four milestones like the CENAME contract", () => {
  assert.equal(deriveStatus(ms(funded)), STATUS.created);
  assert.equal(deriveStatus(ms({ 0: { flags: { released: true } } })), STATUS.budget);
  assert.equal(deriveStatus(ms({ 0: { flags: { released: true } }, 1: { status: MS_STATUS.delivered } })), STATUS.sketches);
  assert.equal(deriveStatus(ms({ 0: { flags: { released: true } }, 1: { flags: { released: true } } })), STATUS.sketchesOk);
  const jpg = { 0: { flags: { released: true } }, 1: { flags: { released: true } }, 2: { flags: { released: true } } };
  assert.equal(deriveStatus(ms(jpg)), STATUS.jpg);
  assert.equal(deriveStatus(ms({ ...jpg, 3: { status: MS_STATUS.delivered } })), STATUS.finals);
  assert.equal(deriveStatus(ms({ ...jpg, 3: { flags: { released: true } } })), STATUS.completed);
  assert.equal(deriveStatus(ms({ 1: { flags: { disputed: true, resolved: true } } })), STATUS.refunded);
});

test("operator releases budget and JPG only after the artist acts, and in order", () => {
  assert.deepEqual(operatorSteps(ms(funded), false), []);
  assert.deepEqual(operatorSteps(ms({ ...funded, 0: { status: MS_STATUS.accepted, flags: { approved: true } } }), false), [{ kind: "release", index: 0 }]);
  const jpgBeforeSketches = ms({ 0: { flags: { approved: true, released: true } }, 2: { status: MS_STATUS.delivered, flags: { approved: true } } });
  assert.deepEqual(operatorSteps(jpgBeforeSketches, false), []);
});

test("operator releases what the collector approved, mints once all is paid", () => {
  const approvedSketches = ms({ 0: { flags: { released: true } }, 1: { status: MS_STATUS.delivered, flags: { approved: true } } });
  assert.deepEqual(operatorSteps(approvedSketches, false), [{ kind: "release", index: 1 }]);
  const done = ms({ 0: { flags: { released: true } }, 1: { flags: { released: true } }, 2: { flags: { released: true } }, 3: { flags: { released: true } } });
  assert.deepEqual(operatorSteps(done, false), [{ kind: "mint" }]);
  assert.deepEqual(operatorSteps(done, true), []);
});

test("a disputed milestone is resolved, never released", () => {
  const m = ms({ 0: { flags: { released: true } }, 2: { status: MS_STATUS.delivered, flags: { approved: true, disputed: true } } });
  assert.deepEqual(operatorSteps(m, false), [{ kind: "resolve", index: 2 }]);
});

test("allowed actions mirror the contract state machine", () => {
  const created = ms(funded);
  assert.equal(allowedOp("accept", STATUS.created, created), true);
  assert.equal(allowedOp("accept", STATUS.created, ms()), false);
  assert.equal(allowedOp("approveSketches", STATUS.created, created), false);
  assert.equal(allowedOp("jpg", STATUS.sketchesOk, created), true);
  assert.equal(allowedOp("dispute", STATUS.finals, created), false);
  const partly = ms({ 0: { flags: { released: true } }, 1: { flags: { resolved: true } } });
  assert.deepEqual(refundableIndexes(partly), [2, 3]);
  assert.equal(allowedOp("dispute", STATUS.refunded, partly), true);
  const settled = ms({ 0: { flags: { released: true } }, 1: { flags: { released: true } }, 2: { flags: { resolved: true } }, 3: { flags: { resolved: true } } });
  assert.deepEqual(refundableIndexes(settled), []);
  assert.equal(allowedOp("dispute", STATUS.refunded, settled), false);
});

test("CENAME charges 4%, 4.3% with the 0.3% protocol fee", () => {
  assert.equal(PLATFORM_FEE_PCT, 4);
  assert.equal(PLATFORM_FEE_PCT + PROTOCOL_FEE_PCT, 4.3);
});

test("dispute refunds pass the gross milestone amount, the contract deducts the 4.3% once", () => {
  assert.equal(refundAmount(1.25), 1.25);
  assert.equal(refundAmount(5), 5);
  assert.equal(refundAmount(8.75), 8.75);
});

test("evidence round-trips and ignores foreign text", () => {
  assert.deepEqual(decodeEvidence(encodeEvidence("https://x/y.webp", "ab12")), { url: "https://x/y.webp", hash: "ab12" });
  assert.deepEqual(decodeEvidence("Evidence"), { url: "", hash: "" });
});

test("view matches the contract's commission shape", () => {
  const rec: TwRecord = {
    id: 100_001, contractId: "CESC", engagementId: "cename-100001", collector: "GCOL", artist: "GART", title: "t", brief: "b",
    total: "50000000", royaltyBps: 1000, createdAt: 1, deadline: 2, extension: null, extensions: 0, certId: 3, txs: {},
  };
  const v = toView(rec, ms({ 0: { flags: { released: true } }, 1: { status: MS_STATUS.delivered, evidence: encodeEvidence("u", "h") } }), "CUSDC");
  assert.equal(v.status, STATUS.sketches);
  assert.equal(v.released, "12500000");
  assert.equal(v.sketch_url, "u");
  assert.equal(v.cert_id, 100_003);
});
