import { test } from "node:test";
import assert from "node:assert/strict";
import { filterRows, fundRows, stagesPaid, stateOf, summarize, type FundInput } from "./funds.ts";

const U = 10_000_000n;
const A = "GARTIST", B = "GBUYER", X = "GOTHER";
const c = (id: number, p: Partial<FundInput>): FundInput => ({
  id, collector: B, artist: A, token: "", title: "Obra " + id, brief: "", total: 40n * U, released: 0n, refunded: 0n, royalty_bps: 0,
  created_at: BigInt(1000 + id), deadline: 0n, status: 0, sketch_url: "", sketch_hash: "", jpg_url: "", jpg_hash: "", work_url: "", work_hash: "", cert_id: 0,
  ext_deadline: 0n, ext_reason: "", extensions: 0, slug: "ana", ...p,
});

test("stages and human state follow the ticket", () => {
  assert.equal(stagesPaid({ status: 0, total: 40n * U, released: 0n }), 0);
  assert.equal(stagesPaid({ status: 3, total: 40n * U, released: 20n * U }), 2);
  assert.equal(stagesPaid({ status: 6, total: 40n * U, released: 40n * U }), 4);
  assert.equal(stagesPaid({ status: 7, total: 40n * U, released: 10n * U }), 1);
  assert.equal(stateOf(0), "pending");
  assert.equal(stateOf(2), "review");
  assert.equal(stateOf(5), "review");
  assert.equal(stateOf(4), "active");
  assert.equal(stateOf(6), "done");
  assert.equal(stateOf(7), "refunded");
});

test("rows split sales and purchases by role, newest first", () => {
  const items = [
    c(1, { status: 6, released: 40n * U, cert_id: 7 }),
    c(2, { collector: X, status: 3, released: 20n * U }),
    c(3, { artist: X, collector: A }),
    c(4, { collector: X, artist: X }),
  ];
  const rows = fundRows(items, [A]);
  assert.deepEqual(rows.map((r) => r.key), ["3-purchase", "2-sale", "1-sale"]);
  assert.equal(rows[2].certHref, "/@ana#/certificado/7");
  assert.equal(rows[1].certHref, null);
  assert.equal(rows[0].href, "/@ana#/encargo/3");
  assert.deepEqual(filterRows(rows, "sale").map((r) => r.id), [2, 1]);
  assert.deepEqual(filterRows(rows, "purchase").map((r) => r.id), [3]);
  assert.equal(filterRows(rows, "all").length, 3);
});

test("summary totals in progress, collected and bought", () => {
  const rows = fundRows([
    c(1, { status: 6, released: 40n * U, cert_id: 1 }),
    c(2, { collector: X, status: 3, released: 20n * U }),
    c(3, { artist: X, collector: A, status: 7, refunded: 30n * U, released: 10n * U }),
    c(4, { artist: X, collector: A, status: 4, released: 30n * U }),
    c(5, { collector: X, status: 0 }),
  ], [A]);
  const s = summarize(rows);
  assert.equal(s.sales, 3);
  assert.equal(s.purchases, 2);
  assert.equal(s.collected, 60n * U);
  assert.equal(s.bought, 50n * U);
  assert.equal(s.inProgress, 20n * U + 40n * U + 10n * U);
});

test("demo account playing both sides counts each side once", () => {
  const rows = fundRows([c(9, { collector: B, artist: A, status: 1, released: 10n * U })], [A, B]);
  assert.equal(rows.length, 2);
  const s = summarize(rows);
  assert.equal(s.inProgress, 30n * U);
});
