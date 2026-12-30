import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import * as hashes from "node:crypto";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createServer } from "vite";
import { Keypair } from "@stellar/stellar-sdk";
import { D1KV, type D1Like } from "./d1kv.ts";

let server: Awaited<ReturnType<typeof createServer>>;
let worker: any;
let KATHO: any;
let resetMcpCache: () => void;

before(async () => {
  server = await createServer({ configFile: false, root: new URL("..", import.meta.url).pathname, server: { middlewareMode: true, hmr: false }, appType: "custom", logLevel: "error" });
  worker = (await server.ssrLoadModule("/worker/index.ts")).default;
  KATHO = (await server.ssrLoadModule("/src/artist.ts")).KATHO;
  resetMcpCache = (await server.ssrLoadModule("/worker/mcp.ts")).resetMcpCache;
});
after(async () => { await server?.close(); });

const DEMO = "GDRPMOE6HBRTA7SIPHWMNCZ5LCELFJ4D5BC3QQ67IXOJ36MBF4TMLG3M";

function fixture() {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
  const DB: D1Like = {
    prepare(sql: string) {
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
  return { db, DB, KV: new D1KV(DB) };
}

function profile(slug: string, address: string, name = slug) {
  const p = structuredClone(KATHO);
  delete p.googleEmail;
  Object.assign(p, { slug, address, name, kind: "artist" });
  const base = { ...p.types[0], priceCurrency: "USDC", priceUsdc: 10 };
  delete base.priceArs;
  p.types = [
    { ...base, id: "real", name: "Retrato" },
    { ...base, id: "sample", name: "Oferta oculta manualmente" },
    { ...base, id: "named", name: "Obra demo" },
  ];
  return p;
}

test("hides marked demo profiles, offers, reviews and guest data while keeping direct access", async () => {
  const env = fixture();
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    if (String(input).startsWith("https://dolarapi.com/")) return Response.json({ venta: 1500, fechaActualizacion: "2026-12-30T21:02:00.000Z" });
    throw new Error("unexpected fetch " + String(input));
  };
  try {
    const real = profile("pintora", Keypair.random().publicKey(), "Pintora");
    const demo = profile("demo_artista_ipfs", DEMO, "Artista Demo");
    const collector = profile("demo_coleccion_ipfs", "GBARSHOMTCXKGL4OVXOKLQMR6A2HMS7ZL5L2VGUUTBZ4GZY6QDHMGACA", "Coleccionista Demo");
    collector.kind = "collector";
    const manual = profile("otra", Keypair.random().publicKey(), "Otra");
    for (const p of [real, demo, collector, manual]) {
      await env.KV.put("profile:" + p.slug, JSON.stringify(p));
      await env.KV.put("addr:" + p.address, p.slug);
    }
    const migration = readFileSync(new URL("./migrations/002_demo_data.sql", import.meta.url), "utf8");
    env.db.exec(migration);
    env.db.exec(migration);
    env.db.prepare("INSERT INTO demo_data (key) VALUES (?), (?)").run("profile:otra", "offer:pintora:sample");
    // Rewriting a profile must not clear its mark.
    await env.KV.put("profile:demo_artista_ipfs", JSON.stringify(demo));

    const get = async (path: string, session?: string) => {
      const r: Response = await worker.fetch(new Request("https://cename.com.ar" + path, { headers: session ? { cookie: "cename_sess=" + session } : {} }), env);
      return { status: r.status, body: await r.json() as any };
    };
    const send = async (path: string, body: unknown, session = "", extra: Record<string, string> = {}, method = "POST") => {
      const r: Response = await worker.fetch(new Request("https://cename.com.ar" + path, {
        method,
        headers: { "content-type": "application/json", "cf-connecting-ip": "192.0.2.8", ...(session ? { cookie: "cename_sess=" + session } : {}), ...extra },
        body: JSON.stringify(body),
      }), env);
      return { status: r.status, body: await r.json() as any };
    };
    const mcp = async (name: string, args: Record<string, unknown> = {}) => {
      const r = await send("/mcp", { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } });
      return r.body.result;
    };

    resetMcpCache();
    let dir = (await get("/api/profiles")).body.profiles;
    assert.deepEqual(dir.map((p: any) => p.slug).sort(), ["kathonejo", "pintora"]);
    assert.deepEqual(dir.find((p: any) => p.slug === "pintora").types.map((t: any) => t.id), ["real"]);

    const search = await mcp("search_commissions");
    assert.equal(search.isError, false);
    assert.deepEqual([...new Set(search.structuredContent.commissions.map((c: any) => c.artist.handle))].sort(), ["kathonejo", "pintora"]);
    assert.equal(search.structuredContent.commissions.some((c: any) => c.id === "pintora/sample" || c.id === "pintora/named"), false);

    const direct = await get("/api/profiles/demo_artista_ipfs");
    assert.equal(direct.status, 200);
    assert.equal(direct.body.isDemo, true);
    assert.equal(direct.body.types.length, 3);
    assert.equal((await get("/api/profiles/demo_coleccion_ipfs")).body.isDemo, true);
    assert.equal((await get("/api/profiles/pintora")).body.isDemo, false);
    assert.equal((await get("/api/demo?certificate=100006&commission=100019")).body.isDemo, true);
    assert.equal((await get("/api/demo?commission=100017")).body.isDemo, true);
    assert.equal((await get("/api/demo?commission=100008")).body.isDemo, false);
    assert.equal((await get("/api/demo?profile=pintora&offer=sample")).body.isDemo, true);
    const artist = await mcp("get_artist", { handle: "demo_artista_ipfs" });
    assert.equal(artist.isError, false);
    assert.equal(artist.structuredContent.artist.label, "Example");

    const llms: Response = await worker.fetch(new Request("https://cename.com.ar/llms.txt"), env);
    assert.doesNotMatch(await llms.text(), /demo_artista_ipfs|demo_coleccion_ipfs|Artista Demo/);

    const realSession = "b".repeat(48);
    await env.KV.put("sess:" + realSession, JSON.stringify({ address: real.address, kind: "passkey" }));
    await env.KV.put("follow:" + real.address, JSON.stringify(["demo_artista_ipfs", "pintora"]));
    const follows = await get("/api/follows", realSession);
    assert.deepEqual(follows.body.slugs, ["pintora"]);
    assert.deepEqual(follows.body.profiles.map((p: any) => p.slug), ["pintora"]);

    const guest = Keypair.random();
    const guestArtist = Keypair.random();
    const sign = (kp: Keypair) => {
      const header = Buffer.from("Stellar Signed Message:" + String.fromCharCode(10));
      const message = Buffer.from("CENAME guest demo" + String.fromCharCode(10) + kp.publicKey());
      const { createHash } = hashes;
      const digest = createHash("sha256").update(Buffer.concat([header, message])).digest();
      return Buffer.from(kp.sign(digest)).toString("base64");
    };
    const bad = await send("/api/demo", { guests: [{ address: real.address, signature: sign(guest) }] });
    assert.equal(bad.status, 403);
    const registered = await send("/api/demo", { guests: [guest, guestArtist].map((kp) => ({ address: kp.publicKey(), signature: sign(kp) })) });
    assert.equal(registered.status, 200, JSON.stringify(registered.body));
    assert.equal((await get("/api/demo?address=" + guestArtist.publicKey())).body.isDemo, true);

    const gp = profile("invitada", guest.publicKey(), "Invitada");
    await env.KV.put("profile:invitada", JSON.stringify(gp));
    await env.KV.put("addr:" + guest.publicKey(), "invitada");

    // A guest creating its profile is marked before the profile becomes public.
    const guest2 = Keypair.random();
    const guestSession = "c".repeat(48);
    await env.KV.put("sess:" + guestSession, JSON.stringify({ address: guest2.publicKey(), kind: "passkey" }));
    const gp2 = profile("invitada2", guest2.publicKey(), "Invitada dos");
    const created = await send("/api/profiles", gp2, guestSession, { "x-cename-demo": "1" });
    assert.equal(created.status, 200, JSON.stringify(created.body));
    const edited = await send("/api/profiles/invitada2", gp2, guestSession, {}, "PUT");
    assert.equal(edited.status, 200, JSON.stringify(edited.body));

    dir = (await get("/api/profiles")).body.profiles;
    assert.deepEqual(dir.map((p: any) => p.slug).sort(), ["kathonejo", "pintora"]);
    resetMcpCache();
    const again = await mcp("search_commissions");
    assert.equal(again.structuredContent.commissions.some((c: any) => c.artist.handle.startsWith("invitada")), false);

    const review = (commissionId: number, name: string) => ({ commissionId, stars: 5, text: "Muy buen trabajo", name, type: "Retrato", date: "2026-12-30" });
    await env.KV.put("profile:" + KATHO.slug, JSON.stringify(KATHO));
    await env.KV.put("reviews:" + KATHO.slug, JSON.stringify([review(100008, "Real"), review(100017, "Demo")]));
    const reviews = await get("/api/reviews/" + KATHO.slug);
    assert.deepEqual(reviews.body.items.map((r: any) => r.name), ["Real"]);

    await env.KV.put("donateboard:" + real.address, JSON.stringify({ donors: [
      { rank: 1, amount: 5, address: guest.publicKey(), hash: "1" },
      { rank: 2, amount: 3, address: real.address, slug: "pintora", hash: "2" },
    ] }));
    const donations = await get("/api/donations/pintora");
    assert.deepEqual(donations.body.donors.map((d: any) => d.address), [real.address]);

    const plan = env.db.prepare("EXPLAIN QUERY PLAN SELECT kv.key, kv.value FROM kv WHERE kv.key >= ? AND kv.key < ? AND (kv.expires_at IS NULL OR kv.expires_at > ?) AND " +
      (await server.ssrLoadModule("/worker/demo.ts")).PUBLIC_PROFILE_FILTER + " ORDER BY kv.key LIMIT ?").all("profile:", "profile:" + String.fromCharCode(65535), 0, 500);
    assert.match(JSON.stringify(plan), /SEARCH kv USING INDEX/);
    assert.equal((env.db.prepare("SELECT count(*) AS n FROM kv WHERE key LIKE 'profile:demo_%'").get() as any).n, 2);
  } finally {
    globalThis.fetch = realFetch;
  }
});
