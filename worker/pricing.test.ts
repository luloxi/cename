import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { Account, Address, Contract, Keypair, Networks, TransactionBuilder, nativeToScVal } from "@stellar/stellar-sdk";
import { D1KV, type D1Like } from "./d1kv.ts";
import { attachQuote, badPasskeyCreate, commissionPrice, currentPriceMatches, getRate, insertQuote, loadPricingProfile, makeQuote, normalizeProfilePrices, rateApi, saveOfferPrices } from "./pricing.ts";
import { roundUsdc, toArs, toUsdc, currentUsdc } from "../src/currency.ts";
import { CONTRACT_ID } from "../src/config.ts";

function fixture() {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
  const DB: D1Like = {
    prepare(sql: string) {
      const bind = (...values: unknown[]) => ({
        async first<T>() { return (db.prepare(sql).get(...values as any[]) as T) ?? null; },
        async all<T>() { return { results: db.prepare(sql).all(...values as any[]) as T[] }; },
        async run() { return db.prepare(sql).run(...values as any[]); },
      });
      return { bind, ...bind() };
    },
  };
  return { db, DB, KV: new D1KV(DB) };
}

const ARTIST = Keypair.random().publicKey();
const BUYER = Keypair.random().publicKey();
const realFetch = globalThis.fetch;
const realNow = Date.now;
let shift = 0;
let mode: "ok" | "criptoya" | "down" = "ok";
let venta = 1500;
let calls: string[] = [];

beforeEach(() => {
  shift = 0; mode = "ok"; venta = 1500; calls = [];
  Date.now = () => realNow() + shift;
  globalThis.fetch = async (input) => {
    const url = String(input);
    calls.push(url);
    if (url.startsWith("https://dolarapi.com/") && mode === "ok") return Response.json({ venta, fechaActualizacion: "2026-12-30T21:02:00.000Z" });
    if (url.startsWith("https://criptoya.com/") && mode === "criptoya") return Response.json({ binance: { ask: 1480 } });
    if (url.startsWith("https://dolarapi.com/") || url.startsWith("https://criptoya.com/")) return new Response("fail", { status: 503 });
    throw new Error("unexpected fetch " + url);
  };
});
afterEach(() => {
  globalThis.fetch = realFetch;
  Date.now = realNow;
  delete (globalThis as any).caches;
});

function profile(): any {
  return {
    slug: "pintora", name: "Pintora", address: ARTIST, works: [],
    types: [
      { id: "pesos", name: "En pesos", medium: "", priceCurrency: "ARS", priceArs: 50000, priceUsdc: 0.01, royaltyPct: 5 },
      { id: "dolares", name: "En USDC", medium: "", priceUsdc: 44, royaltyPct: 5 },
    ],
  };
}
async function seeded() {
  const env = fixture();
  const p = profile();
  await normalizeProfilePrices(env, p);
  await saveOfferPrices(env, p);
  await env.KV.put("profile:pintora", JSON.stringify(p));
  await env.KV.put("addr:" + ARTIST, "pintora");
  return { env, p };
}

test("converts and rounds USDC to two decimals and ARS to whole pesos", () => {
  assert.equal(roundUsdc(1.005), 1.01);
  assert.equal(roundUsdc(1.004), 1);
  assert.equal(toUsdc(50000, 1500), 33.33);
  assert.equal(toUsdc(1000, 1500.1), 0.67);
  assert.equal(toArs(44, 1752.73), 77120);
  assert.equal(toArs(1, 1234.49), 1234);
  assert.equal(toArs(1, 1234.5), 1235);
  assert.equal(currentUsdc({ priceUsdc: 1, priceCurrency: "ARS", priceArs: 6000 }, 1200), 5);
  assert.equal(currentUsdc({ priceUsdc: 44 }, 1200), 44);
});

test("caches the rate for ten minutes and falls back to CriptoYa and the saved value", async () => {
  const env = fixture();
  const store = new Map<string, string>();
  (globalThis as any).caches = { default: {
    async match(k: Request) { const v = store.get(k.url); return v ? new Response(v) : undefined; },
    async put(k: Request, r: Response) { store.set(k.url, await r.text()); },
  } };
  const first = await rateApi(new Request("https://cename.com.ar/api/rate"), env);
  assert.deepEqual(await first.json(), { pair: "USDC/ARS", rate: 1500, source: "dolarapi", updatedAt: "2026-12-30T21:02:00.000Z" });
  shift = 9 * 60_000;
  venta = 1600;
  assert.equal((await getRate(env))?.rate, 1500);
  assert.equal(calls.length, 1);

  shift = 11 * 60_000;
  mode = "criptoya";
  assert.deepEqual([(await getRate(env))?.rate, (await getRate(env))?.source], [1480, "criptoya"]);

  shift = 22 * 60_000;
  mode = "down";
  const saved = await getRate(env);
  assert.equal(saved?.rate, 1480);
  assert.equal(saved?.source, "saved");

  const empty = fixture();
  store.clear();
  assert.equal((await rateApi(new Request("https://cename.com.ar/api/rate"), empty)).status, 503);
});

test("server recalculates ARS offers, stores the rate and rejects a manipulated amount", async () => {
  const { env, p } = await seeded();
  assert.equal(p.types[0].priceUsdc, 33.33);
  assert.deepEqual(env.db.prepare("SELECT type_id, currency, price_ars FROM offer_prices ORDER BY type_id").all().map((r: any) => ({ ...r })), [
    { type_id: "dolares", currency: "USDC", price_ars: null },
    { type_id: "pesos", currency: "ARS", price_ars: 50000 },
  ]);

  shift = 11 * 60_000;
  venta = 2000;
  const q = await makeQuote(env, { slug: "pintora", typeId: "pesos", artist: ARTIST, collector: BUYER, total: "1", priceUsdc: 0.01, exchangeRate: 999999 });
  assert.equal(q.total, "250000000");
  assert.equal(q.exchange_rate, 2000);
  await insertQuote(env, q);

  assert.equal(await currentPriceMatches(env, ARTIST, 10000000n, 500, BUYER), false);
  assert.equal(await currentPriceMatches(env, ARTIST, 250000000n, 500, BUYER), true);

  const usd = await makeQuote(env, { slug: "pintora", typeId: "dolares", artist: ARTIST, collector: BUYER });
  assert.equal(usd.total, "440000000");
  assert.equal(usd.currency, "USDC");

  // A quote issued moments before signing stays valid if the cached rate changes meanwhile.
  shift = 22 * 60_000;
  venta = 2500;
  assert.equal(await currentPriceMatches(env, ARTIST, 250000000n, 500, BUYER), true);
  assert.equal(await currentPriceMatches(env, ARTIST, 250000000n, 500), false);

  assert.equal(await attachQuote(env, q.id, 7, { collector: BUYER, artist: ARTIST, total: 1 }), null);
  assert.equal(await attachQuote(env, q.id, 7, { collector: ARTIST, artist: ARTIST, total: 25 }), null);
  await attachQuote(env, q.id, 7, { collector: BUYER, artist: ARTIST, total: 25 });
  const saved = await commissionPrice(env, 7);
  assert.equal(saved?.exchangeRate, 2000);
  assert.equal(saved?.priceArs, 50000);
  assert.equal(saved?.priceUsdc, 25);
  assert.equal(saved?.currency, "ARS");
});

test("existing offers without currency remain in USDC and invalid currencies are rejected", async () => {
  const env = fixture();
  const old = profile();
  old.types = [{ id: "old", name: "Old", priceUsdc: 12, royaltyPct: 0 }];
  await env.KV.put("profile:pintora", JSON.stringify(old));
  await env.KV.put("addr:" + ARTIST, "pintora");
  const q = await makeQuote(env, { slug: "pintora", typeId: "old", artist: ARTIST, collector: BUYER });
  assert.equal(q.currency, "USDC");
  assert.equal(q.total, "120000000");
  assert.equal((await loadPricingProfile(env, "pintora"))?.types[0].priceUsdc, 12);
  const bad = profile();
  bad.types[0].priceCurrency = "EUR";
  await assert.rejects(() => normalizeProfilePrices(env, bad), /priceCurrency/);
  bad.types[0].priceCurrency = "ARS";
  bad.types[0].priceArs = -5;
  await assert.rejects(() => normalizeProfilePrices(env, bad), /priceUsdc/);
  await assert.rejects(() => makeQuote(env, { slug: "otra", typeId: "old", artist: ARTIST, collector: BUYER }), /bad_request/);
});

test("passkey relay rejects a manipulated create transaction", async () => {
  const { env } = await seeded();
  const build = (units: bigint) => {
    const args = [
      new Address(BUYER).toScVal(), new Address(ARTIST).toScVal(), new Address(CONTRACT_ID).toScVal(),
      nativeToScVal("t", { type: "string" }), nativeToScVal("b", { type: "string" }),
      nativeToScVal(units, { type: "i128" }), nativeToScVal(1000n, { type: "u64" }), nativeToScVal(500, { type: "u32" }),
    ];
    const tx = new TransactionBuilder(new Account(BUYER, "0"), { fee: "100", networkPassphrase: Networks.TESTNET })
      .addOperation(new Contract(CONTRACT_ID).call("create", ...args)).setTimeout(100).build();
    return (tx.toEnvelope() as any).v1.tx.operations[0].body.invokeHostFunctionOp.hostFunction.toXDR("base64") as string;
  };
  assert.equal(await badPasskeyCreate(env, build(333300000n)), false);
  assert.equal(await badPasskeyCreate(env, build(100000n)), true);
});

test("full Worker flow: saves ARS prices and Trustless Work ignores client-supplied amounts", async () => {
  const { createServer } = await import("vite");
  const server = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false }, appType: "custom", logLevel: "error" });
  try {
    const worker = (await server.ssrLoadModule("/worker/index.ts")).default;
    const { KATHO } = await server.ssrLoadModule("/src/artist.ts");
    const env: any = fixture();
    env.TRUSTLESS_WORK_API_KEY = "test";
    env.TW_RESOLVER_SECRET = Keypair.random().secret();
    env.FAUCET_SECRET = Keypair.random().secret();
    env.CERT_CONTRACT_ID = KATHO.address;
    env.ESCROW_PROVIDER = "trustless";

    const session = "a".repeat(48);
    await env.KV.put("sess:" + session, JSON.stringify({ address: ARTIST, kind: "passkey" }));

    const p = structuredClone(KATHO);
    p.slug = "pintora";
    p.address = ARTIST;
    delete p.googleEmail;
    p.types = [{ ...p.types[0], id: "pesos", priceCurrency: "ARS", priceArs: 75000, priceUsdc: 1 }];

    const rateFetch = globalThis.fetch;
    const deployed: any[] = [];
    globalThis.fetch = async (input, init) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.startsWith("https://dev.api.trustlesswork.com/")) {
        deployed.push(JSON.parse(String(init?.body)));
        const tx = new TransactionBuilder(new Account(BUYER, String(deployed.length)), { fee: "100", networkPassphrase: Networks.TESTNET }).setTimeout(100).build();
        return Response.json({ unsignedTransaction: tx.toXDR() });
      }
      return rateFetch(input, init);
    };
    const send = async (path: string, body: unknown, method = "POST") => {
      const r: Response = await worker.fetch(new Request("https://cename.com.ar" + path, {
        method, headers: { "content-type": "application/json", cookie: "cename_sess=" + session, "cf-connecting-ip": "192.0.2.9" },
        body: JSON.stringify(body),
      }), env);
      return { status: r.status, body: (await r.json()) as any };
    };

    const created = await send("/api/profiles", p);
    assert.equal(created.status, 200, JSON.stringify(created.body));
    let stored = await env.KV.get("profile:pintora", "json");
    assert.equal(stored.types[0].priceUsdc, 50);
    assert.equal(stored.types[0].priceArs, 75000);

    p.types[0].priceArs = 60000;
    const edited = await send("/api/profiles/pintora", p, "PUT");
    assert.equal(edited.status, 200, JSON.stringify(edited.body));
    stored = await env.KV.get("profile:pintora", "json");
    assert.equal(stored.types[0].priceUsdc, 40);

    const dir = await worker.fetch(new Request("https://cename.com.ar/api/profiles"), env);
    const listed = ((await dir.json()) as any).profiles.find((x: any) => x.slug === "pintora");
    assert.equal(listed.types[0].priceCurrency, "ARS");

    const base = { signer: BUYER, artist: ARTIST, title: "Obra", brief: "Una obra", total: "10000000", royaltyBps: 0, deadlineSecs: 86400, rate: 1, exchangeRate: 1 };
    const direct = await send("/api/escrow/tw", { ...base, slug: "pintora", typeId: "pesos", idem: "direct-123456" });
    assert.equal(direct.status, 200, JSON.stringify(direct.body));
    const rec = await env.KV.get("tw:c:" + direct.body.id, "json");
    assert.equal(rec.total, "400000000");
    assert.equal(rec.price.exchangeRate, 1500);
    assert.equal(rec.royaltyBps, Math.round(p.types[0].royaltyPct * 100));

    const quote = await send("/api/price-quote", { slug: "pintora", typeId: "pesos", artist: ARTIST, collector: BUYER, total: "1", priceUsdc: 1, exchangeRate: 1 });
    assert.equal(quote.status, 200, JSON.stringify(quote.body));
    assert.equal(quote.body.total, "400000000");
    const quoted = await send("/api/escrow/tw", { ...base, slug: "pintora", typeId: "pesos", quoteId: quote.body.id, idem: "quoted-123456" });
    assert.equal(quoted.status, 200, JSON.stringify(quoted.body));
    assert.equal((await env.KV.get("tw:c:" + quoted.body.id, "json")).total, "400000000");
    assert.equal((await commissionPrice(env, quoted.body.id))?.exchangeRate, 1500);

    const reused = await send("/api/escrow/tw", { ...base, slug: "pintora", typeId: "pesos", quoteId: quote.body.id, idem: "reused-123456" });
    assert.equal(reused.body.error, "bad_price");
    const tampered = await send("/api/escrow/tw", { ...base, royaltyBps: rec.royaltyBps, idem: "tamper-123456" });
    assert.equal(tampered.body.error, "bad_price");
    assert.equal(deployed.length, 2);
    assert.equal(deployed[0].milestones.reduce((n: number, m: any) => n + Number(m.amount), 0), 40);

    const mcp = await worker.fetch(new Request("https://cename.com.ar/mcp", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "get_artist", arguments: { handle: "pintora" } } }),
    }), env);
    const mcpText = await mcp.text();
    assert.match(mcpText, /listing_currency/);
    assert.match(mcpText, /ARS/);
  } finally {
    await server.close();
  }
});
