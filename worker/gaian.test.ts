import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { Account, Asset, Keypair, Memo, Networks, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { b64urlPadded, canonicalBody, checkOrderXdr, gaianApi, parsePrepare, sandboxKyc, signGaian } from "./gaian.ts";

const me = Keypair.random();
const other = Keypair.random();

function env(extra: Record<string, unknown> = {}) {
  const kv = new Map<string, string>();
  return {
    kv,
    KV: {
      get: async (k: string, t?: string) => { const v = kv.get(k); return v === undefined ? null : t === "json" ? JSON.parse(v) : v; },
      put: async (k: string, v: string) => { kv.set(k, v); },
    },
    ...extra,
  } as any;
}
const req = (path: string, method = "GET", body?: unknown) => new Request("https://cename.com.ar" + path, { method, headers: { "content-type": "application/json", "cf-connecting-ip": "1.2.3.4" }, body: body === undefined ? undefined : JSON.stringify(body) });
const call = (e: any, path: string, method = "GET", body?: unknown, s: any = { address: me.publicKey(), kind: "wallet" }) => gaianApi(req(path, method, body), e, new URL("https://cename.com.ar" + path), s);

test("canonicalBody sorts top-level keys and is compact", () => {
  assert.equal(canonicalBody({ b: 1, a: { z: 1, y: 2 }, c: [2, 1] }), '{"a":{"z":1,"y":2},"b":1,"c":[2,1]}');
  assert.equal(canonicalBody(undefined), "");
  assert.equal(canonicalBody(null), "");
});

test("signature is base64url HMAC-SHA256 and keeps = padding", async () => {
  const secret = "gaian_secret_test", key = "gaian_pub_test", ts = "1797000000";
  const body = canonicalBody({ userId: "u1", amount: 1000 });
  const sig = await signGaian(secret, key, "post", "/api/v2/quote", "", body, ts);
  const expected = createHmac("sha256", secret).update(key + "POST" + "/api/v2/quote" + "" + body + ts).digest("base64").replace(/\+/g, "-").replace(/\//g, "_");
  assert.equal(sig, expected);
  assert.ok(sig.endsWith("="), "padding kept");
  assert.ok(!/[+/]/.test(sig));
  assert.equal(b64urlPadded(new Uint8Array([251, 255]).buffer), "-_8=");
});

test("prepare validation", () => {
  const ok = parsePrepare({ qrString: " 000201 ", amountArs: "1500,50", fromAddress: me.publicKey() });
  assert.deepEqual(ok, { qrString: "000201", amountArs: 1500.5, fromAddress: me.publicKey() });
  assert.equal(parsePrepare({ qrString: "", amountArs: 10, fromAddress: me.publicKey() }), "bad_qr");
  assert.equal(parsePrepare({ qrString: "x", amountArs: 0, fromAddress: me.publicKey() }), "bad_amount");
  assert.equal(parsePrepare({ qrString: "x", amountArs: -5, fromAddress: me.publicKey() }), "bad_amount");
  assert.equal(parsePrepare({ qrString: "x", amountArs: "abc", fromAddress: me.publicKey() }), "bad_amount");
  assert.equal(parsePrepare({ qrString: "x", amountArs: 10, fromAddress: "GNOPE" }), "bad_address");
  assert.equal(parsePrepare(null), "bad_request");
});

test("sandbox KYC is deterministic and uses no real data", () => {
  const a = sandboxKyc(me.publicKey());
  assert.deepEqual(a, sandboxKyc(me.publicKey()));
  assert.match(a.email, /@example\.com$/);
});

test("routes require a session", async () => {
  const r = await call(env(), "/api/gaian/rate", "GET", undefined, null);
  assert.equal(r.status, 401);
});

test("rate reports unavailable when keys are missing", async () => {
  const r = await call(env(), "/api/gaian/rate?country=AR");
  assert.deepEqual(await r.json(), { available: false, configured: false });
  const p = await call(env(), "/api/gaian/prepare", "POST", { qrString: "x", amountArs: 10, fromAddress: me.publicKey() });
  assert.equal(p.status, 503);
});

test("prepare rejects another wallet and bad input before calling Gaian", async () => {
  const e = env({ GAIAN_KEY: "k", GAIAN_SECRET: "s" });
  const r = await call(e, "/api/gaian/prepare", "POST", { qrString: "x", amountArs: 10, fromAddress: other.publicKey() });
  assert.equal(r.status, 403);
  const b = await call(e, "/api/gaian/prepare", "POST", { qrString: "x", amountArs: 0, fromAddress: me.publicKey() });
  assert.equal(b.status, 400);
});

test("per-IP rate limit returns 429", async () => {
  const e = env();
  let last = 0;
  for (let i = 0; i < 121; i++) last = (await call(e, "/api/gaian/rate")).status;
  assert.equal(last, 429);
  const priv = await call(e, "/api/gaian/rate", "GET", undefined, { address: me.publicKey(), kind: "google", email: "lucianoolivabianco@gmail.com" });
  assert.equal(priv.status, 200);
});

test("order and status of another user's order are hidden", async () => {
  const e = env({ GAIAN_KEY: "k", GAIAN_SECRET: "s" });
  await e.KV.put("gaian:order:ord_1", JSON.stringify({ address: other.publicKey(), xdr: "x" }));
  assert.equal((await call(e, "/api/gaian/status/ord_1")).status, 404);
  assert.equal((await call(e, "/api/gaian/order", "POST", { quoteId: "qt_unknown" })).status, 409);
});

test("order XDR check: payer source, payment ops only", () => {
  const dep = Keypair.random();
  const usdc = new Asset("USDC", "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5");
  const tx = new TransactionBuilder(new Account(me.publicKey(), "1"), { fee: "1000", networkPassphrase: Networks.TESTNET })
    .addOperation(Operation.payment({ destination: dep.publicKey(), asset: usdc, amount: "1" })).addMemo(Memo.text("abc123")).setTimeout(120).build();
  assert.deepEqual(checkOrderXdr(tx.toXDR(), me.publicKey()), { ok: true });
  assert.equal(checkOrderXdr(tx.toXDR(), other.publicKey()).ok, false);
  const ct = new TransactionBuilder(new Account(me.publicKey(), "1"), { fee: "1000", networkPassphrase: Networks.TESTNET })
    .addOperation(Operation.changeTrust({ asset: usdc })).setTimeout(120).build();
  assert.equal(checkOrderXdr(ct.toXDR(), me.publicKey()).ok, false);
  assert.equal(checkOrderXdr("nope", me.publicKey()).ok, false);
});
