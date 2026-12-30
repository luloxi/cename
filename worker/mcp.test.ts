import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { nativeToScVal, xdr, Address } from "@stellar/stellar-sdk";
import { D1KV, type D1Like } from "./d1kv.ts";
import { handleMcp, serveLlms, resetMcpCache, MCP_RATE_LIMIT, type McpEnv } from "./mcp.ts";
import { DICTS } from "../src/i18n.ts";
import { contractRules } from "../src/terms.ts";

const CERT = "CCOZP4KE4ZLWMWYMEORLKLO7WBQAYT3TEERQD564IXKJO4ZFZ23TQ4GC";
const ARTIST = "GDRPMOE6HBRTA7SIPHWMNCZ5LCELFJ4D5BC3QQ67IXOJ36MBF4TMLG3M";
const COLLECTOR = "GBARSHOMTCXKGL4OVXOKLQMR6A2HMS7ZL5L2VGUUTBZ4GZY6QDHMGACA";
const OWNER = "GCPVAZKFEFDPVUDTGBIUZ32VQVX7FRTRVOPQ2CUE5O4EINJTHU4B6E6Z";
const MINT = "1".repeat(64);
const TRANSFER = "2".repeat(64);

function cid(data: string | Buffer): string {
  const bytes = [1, 0x55, 0x12, 0x20, ...createHash("sha256").update(data).digest()];
  const alphabet = "abcdefghijklmnopqrstuvwxyz234567";
  let bits = 0, value = 0, out = "b";
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) { out += alphabet[(value >>> (bits - 5)) & 31]; bits -= 5; }
    value &= (1 << bits) - 1;
  }
  if (bits) out += alphabet[(value << (5 - bits)) & 31];
  return out;
}

const artist = {
  slug: "kathonejo", name: "Kathonejo", tagline: "Painter", bio: "Acrylic and digital art.",
  place: "Buenos Aires", address: ARTIST, googleEmail: "private@example.com", shippingAddress: "Private street 123",
  avatar: "/katho/katho.webp", awards: ["Award"], portfolio: null,
  links: [
    { label: "Instagram", url: "https://www.instagram.com/kathonejo", handle: "@kathonejo" },
    { label: "Mail", url: "mailto:private@example.com", handle: "private@example.com" },
  ],
  works: [{ src: "/katho/rosa.webp", title: "Rosa" }],
  types: [
    { id: "retrato", name: "Retrato", medium: "retrato", blurb: "A portrait", priceUsdc: 20, deliveryDays: 7 },
    { id: "mural", name: "Mural", medium: "mural", blurb: "A wall", priceUsdc: 44, deliveryDays: 30 },
    ...Array.from({ length: 22 }, (_, i) => ({ id: "extra" + i, name: "Digital " + i, medium: "digital", blurb: "", priceUsdc: 10 + i, deliveryDays: 5 })),
  ],
};

const originalHash = createHash("sha256").update("original").digest("hex");
const originalCid = cid("original");
const metadata = JSON.stringify({
  commission_id: 100019, artist: ARTIST, collector: COLLECTOR, sha256: originalHash,
  original: { ipfs: "ipfs://" + originalCid, sha256: originalHash },
});
const metadataCid = cid(JSON.stringify(JSON.parse(metadata), null, 2));
const issued = 1798661947;

const realFetch = globalThis.fetch;
let chainHash = "sha256:" + originalHash;

beforeEach(() => {
  resetMcpCache();
  chainHash = "sha256:" + originalHash;
  globalThis.fetch = async (_input, init) => {
    if (String(_input).startsWith("https://dolarapi.com/")) return Response.json({ venta: 1500, fechaActualizacion: "2026-12-30T21:02:00.000Z" });
    const req = JSON.parse(String(init?.body));
    let result: any;
    if (req.method === "simulateTransaction") {
      const sc = new Map<string, any>([
        ["id", nativeToScVal(6, { type: "u32" })],
        ["commission_id", nativeToScVal(100019, { type: "u32" })],
        ["artist", new Address(ARTIST).toScVal()],
        ["collector", new Address(COLLECTOR).toScVal()],
        ["owner", new Address(OWNER).toScVal()],
        ["title", nativeToScVal("Demo work · Digital illustration", { type: "string" })],
        ["work_url", nativeToScVal("ipfs://" + metadataCid, { type: "string" })],
        ["work_hash", nativeToScVal(chainHash, { type: "string" })],
        ["amount", nativeToScVal(80000000n, { type: "i128" })],
        ["issued_at", nativeToScVal(issued, { type: "u64" })],
      ]);
      const entries = [...sc.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) =>
        new (xdr as any).ScMapEntry({ key: nativeToScVal(k, { type: "symbol" }), val: v }));
      const map = xdr.ScVal.scvMap(entries);
      result = { results: [{ xdr: map.toXDR("base64") }] };
    } else if (req.method === "getHealth") {
      result = { oldestLedger: 100, latestLedger: 1200, oldestLedgerCloseTime: String(issued - 1000), latestLedgerCloseTime: String(issued + 1000) };
    } else if (req.method === "getTransaction") {
      result = { status: "SUCCESS", ledger: 1000 };
    } else if (req.method === "getEvents") {
      assert.equal(req.params.startLedger, 1000);
      const event = (name: string, txHash: string, ledgerClosedAt: string) => ({
        contractId: CERT, txHash, ledgerClosedAt,
        topic: [nativeToScVal(name, { type: "symbol" }).toXDR("base64"), nativeToScVal(6, { type: "u32" }).toXDR("base64")],
      });
      result = { events: [event("mint", MINT, "2026-12-30T20:19:07Z"), event("transfer", TRANSFER, "2026-12-30T20:19:57Z")], cursor: String(1200n << 32n) + "-4294967295", latestLedger: 1200 };
    } else throw new Error("unexpected RPC " + req.method);
    return new Response(JSON.stringify({ jsonrpc: "2.0", id: req.id, result }));
  };
});
afterEach(() => { globalThis.fetch = realFetch; });

function fixture() {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
  const queries: string[] = [];
  const DB: D1Like = {
    prepare(sql: string) {
      queries.push(sql);
      return {
        bind(...values: unknown[]) {
          return {
            async first<T>() { return (db.prepare(sql).get(...values as any[]) as T) ?? null; },
            async all<T>() { return { results: db.prepare(sql).all(...values as any[]) as T[] }; },
            async run() { return db.prepare(sql).run(...values as any[]); },
          };
        },
      };
    },
  };
  const KV = new D1KV(DB);
  const objects = new Map<string, string>([
    ["certref/" + CERT + "/6.json", JSON.stringify({ sha256: originalHash, metadataCid, originalCid, scope: "prod", commissionId: 100019, escrow: "" })],
    ["certmeta/prod/" + metadataCid + ".json", metadata],
  ]);
  const MEDIA = { async get(key: string) { const v = objects.get(key); return v === undefined ? null : { text: async () => v }; } };
  const env = { DB, KV, MEDIA, CERT_CONTRACT_ID: CERT, STORAGE_ENV: "prod" } as unknown as McpEnv;
  const deps = {
    getProfile: async (slug: string) => await KV.get<any>("profile:" + slug, "json"),
    slugByAddress: async (address: string) => await KV.get("addr:" + address),
    exempt: async (req: Request) => req.headers.get("cookie") === "privileged=1",
  };
  const ready = (async () => {
    await KV.put("profile:kathonejo", JSON.stringify(artist));
    await KV.put("profile:prueba_hidden", JSON.stringify({ ...artist, slug: "prueba_hidden", name: "Hidden" }));
    await KV.put("profile:collector", JSON.stringify({ ...artist, slug: "collector", name: "Collector", kind: "collector" }));
    await KV.put("profile:owner", JSON.stringify({ slug: "owner", name: "Owner", works: [], types: [] }));
    await KV.put("addr:" + ARTIST, "kathonejo");
    await KV.put("addr:" + COLLECTOR, "collector");
    await KV.put("addr:" + OWNER, "owner");
    await KV.put("tw:c:100019", JSON.stringify({ id: 100019, certId: 6, artist: ARTIST, collector: COLLECTOR, createdAt: issued - 400, brief: "Do not return this brief", txs: { mint: MINT } }));
    queries.length = 0;
  })();
  const send = async (body: unknown, headers: Record<string, string> = {}) => {
    await ready;
    return handleMcp(new Request("https://cename.com.ar/mcp", {
      method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "192.0.2.1", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }), env, deps);
  };
  const rpc = async (method: string, params?: unknown) => {
    const r = await send({ jsonrpc: "2.0", id: 1, method, ...(params === undefined ? {} : { params }) });
    return { status: r.status, type: r.headers.get("content-type"), body: await r.json() as any };
  };
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const r = await rpc("tools/call", { name, arguments: args });
    return r.body.result;
  };
  return { db, env, deps, queries, send, rpc, call, objects, ready, KV };
}

test("MCP initializes and lists only read-only tools", async () => {
  const f = fixture();
  const init = await f.rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } });
  assert.equal(init.status, 200);
  assert.equal(init.type, "application/json");
  assert.equal(init.body.result.protocolVersion, "2025-06-18");
  assert.equal(init.body.result.serverInfo.name, "cename");
  const note = await f.send({ jsonrpc: "2.0", method: "notifications/initialized" });
  assert.equal(note.status, 202);
  assert.equal(await note.text(), "");
  assert.deepEqual((await f.rpc("ping")).body.result, {});
  const list = await f.rpc("tools/list");
  assert.deepEqual(list.body.result.tools.map((x: any) => x.name), ["search_commissions", "get_artist", "verify_certificate", "how_it_works"]);
  for (const tool of list.body.result.tools) assert.equal(tool.annotations.readOnlyHint, true);
  const get = await handleMcp(new Request("https://cename.com.ar/mcp"), f.env, f.deps);
  assert.equal(get.status, 405);
});

test("search_commissions filters public offers by text, category and price", async () => {
  const f = fixture();
  const all = await f.call("search_commissions");
  assert.equal(all.isError, false);
  assert.equal(all.structuredContent.commissions.length, 20);
  assert.equal(all.structuredContent.total, 24);
  const r = await f.call("search_commissions", { query: "kathonejo", category: "retrato", min_price: 15, max_price: 25 });
  assert.equal(r.structuredContent.commissions.length, 1);
  const c = r.structuredContent.commissions[0];
  assert.equal(c.id, "kathonejo/retrato");
  assert.equal(c.title, "Retrato");
  assert.equal(c.artist.handle, "kathonejo");
  assert.equal(c.price.amount, 20);
  assert.equal(c.price.listing_currency, "USDC");
  assert.equal(c.price.ars, 30000);
  assert.equal(r.structuredContent.exchange_rate.rate, 1500);
  assert.equal(c.milestones.length, 4);
  assert.deepEqual(c.milestones.map((m: any) => m.amount_usd), [5, 5, 5, 5]);
  assert.equal(c.commission_url, "https://cename.com.ar/@kathonejo#/encargar/retrato");
  assert.equal((await f.call("search_commissions", { limit: 21 })).isError, true);

  const plan = f.db.prepare("EXPLAIN QUERY PLAN SELECT key, value FROM kv WHERE key > ? AND key < ? AND (expires_at IS NULL OR expires_at > ?) ORDER BY key LIMIT 20").all("profile:", "profile:\uFFFF", 0);
  assert.match(JSON.stringify(plan), /SEARCH kv USING INDEX/);
    for (const q of f.queries.filter((q) => /^\s*SELECT/i.test(q))) {
    if (q.startsWith("SELECT key FROM demo_data")) {
      const plan = f.db.prepare("EXPLAIN QUERY PLAN " + q).all('["profile:kathonejo"]', 1);
      assert.match(JSON.stringify(plan), /SEARCH demo_data USING/);
      assert.match(q, /LIMIT \?/);
    } else assert.match(q, /LIMIT (1|20)\b/);
  }
});

test("get_artist returns only the public profile and its offers", async () => {
  const f = fixture();
  const r = await f.call("get_artist", { handle: "@kathonejo" });
  assert.equal(r.isError, false);
  assert.equal(r.structuredContent.artist.name, "Kathonejo");
  assert.equal(r.structuredContent.artist.links.length, 1);
  assert.equal(r.structuredContent.commissions.length, 20);
  const s = JSON.stringify(r);
  for (const secret of ["private@example.com", "Private street", ARTIST, "googleEmail"]) assert.equal(s.includes(secret), false);
  assert.equal((await f.call("get_artist", { handle: "nobody_here" })).isError, true);
});

test("verify_certificate returns IPFS data, transactions and on-chain comparison", async () => {
  const f = fixture();
  const r = await f.call("verify_certificate", { certificate: 100006 });
  assert.equal(r.isError, false, JSON.stringify(r));
  const c = r.structuredContent;
  assert.equal(c.artist.name, "Kathonejo");
  assert.equal(c.commissioned_by.name, "Collector");
  assert.equal(c.current_owner.name, "Owner");
  assert.equal(c.sha256, originalHash);
  assert.equal(c.ipfs.metadata.cid, metadataCid);
  assert.equal(c.ipfs.original.cid, originalCid);
  assert.equal(c.transactions.mint.explorer_url, "https://stellar.expert/explorer/testnet/tx/" + MINT);
  assert.equal(c.transactions.transfers[0].hash, TRANSFER);
  assert.equal(c.transactions.history_complete, true);
  assert.equal(c.verification.matches_on_chain, true, JSON.stringify(c.verification));
  assert.equal(JSON.stringify(c).includes("Do not return this brief"), false);
  assert.equal(JSON.stringify(c).includes(COLLECTOR), false);

  resetMcpCache();
  chainHash = "sha256:" + "f".repeat(64);
  const changed = await f.call("verify_certificate", { certificate: "100006" });
  assert.equal(changed.structuredContent.verification.matches_on_chain, false);
  assert.equal((await f.call("verify_certificate", { certificate: -1 })).isError, true);
});

test("how_it_works quotes the app text", async () => {
  const f = fixture();
  const r = await f.call("how_it_works");
  assert.equal(r.isError, false);
  const h = r.structuredContent;
  assert.equal(h.steps[0].text, DICTS.en.landSteps[0][1]);
  assert.equal(h.fee.total_percent, 4.3);
  assert.ok(h.fee.text.includes("4.3%"));
  assert.deepEqual(h.disputes.rules.map((x: any) => [x.title, x.text]), DICTS.en.disputesBody);
});

test("MCP rejects malformed requests and writes, and limits requests per IP", async () => {
  const f = fixture();
  assert.equal(((await (await f.send("{")).json()) as any).error.code, -32700);
  assert.equal(((await (await f.send([])).json()) as any).error.code, -32600);
  assert.equal((await f.rpc("write")).body.error.code, -32601);
  assert.equal((await f.rpc("tools/call", { name: "transfer_funds", arguments: {} })).body.error.code, -32602);
  for (let i = 4; i < MCP_RATE_LIMIT; i++) await f.rpc("ping");
  const limited = await f.send({ jsonrpc: "2.0", id: 2, method: "ping" });
  assert.equal(limited.status, 429);
  const other = await f.send({ jsonrpc: "2.0", id: 3, method: "ping" }, { "cf-connecting-ip": "192.0.2.2" });
  assert.equal(other.status, 200);
  const exempt = await f.send({ jsonrpc: "2.0", id: 4, method: "ping" }, { cookie: "privileged=1" });
  assert.equal(exempt.status, 200);
});

test("llms.txt is UTF-8 plain text with the app's legal text, and is discoverable", async () => {
  const r = serveLlms(new Request("https://cename.com.ar/llms.txt"));
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("content-type"), "text/plain; charset=utf-8");
  const body = await r.text();
  assert.ok(body.startsWith("# CENAME\n"));
  for (const link of ["https://cename.com.ar/explorar", "https://cename.com.ar/legal", "https://github.com/luloxi/cename", "https://cename.com.ar/mcp"]) assert.ok(body.includes(link));
  for (const [, p] of [...DICTS.en.termsBody, ...DICTS.en.disputesBody]) assert.ok(body.includes(p));
  assert.ok(body.includes(contractRules("en")));
  const wrangler = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8");
  assert.match(wrangler, /"run_worker_first": \[[^\]]*"\/llms.txt"[^\]]*"\/mcp"/);
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.ok(html.includes('<link rel="alternate" type="text/plain" href="/llms.txt">'));
});
