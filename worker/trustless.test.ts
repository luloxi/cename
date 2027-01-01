// @ts-nocheck
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { Keypair } from "@stellar/stellar-sdk";
import { D1KV, type D1Like } from "./d1kv.ts";

function memEnv(certContractId: string) {
  const db = new DatabaseSync(":memory:");
  for (const f of ["worker/schema.sql","worker/migrations/001_price_currency.sql","worker/migrations/002_demo_data.sql"]) {
    db.exec(readFileSync(f, "utf8"));
  }
  const DB: D1Like = {
    prepare(sql: string) {
      const st = db.prepare(sql);
      return {
        bind(...a: unknown[]) {
          return {
            async first<T>() { return (st.get(...(a as any)) as T) ?? null; },
            async all<T>() { return { results: st.all(...(a as any)) as T[] }; },
            async run() { st.run(...(a as any)); return {}; },
          };
        },
      };
    },
  };
  const KV = new D1KV(DB);
  const env: any = {
    DB, KV,
    WALLET_KEY: "test-wallet-key-32-bytes-minimum!!",
    TRUSTLESS_WORK_API_KEY: "test-key",
    TW_OPERATOR_SECRET: Keypair.random().secret(),
    TW_RESOLVER_SECRET: Keypair.random().secret(),
    FAUCET_SECRET: Keypair.random().secret(),
    CERT_CONTRACT_ID: certContractId,
    ESCROW_PROVIDER: "trustless",
  };
  return { env, KV };
}

test("TrustlessWork fast-fail, setup skip, and email/username passwordAuth", async () => {
  const { createServer } = await import("vite");
  const server = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false }, appType: "custom", logLevel: "error" });
  try {
    const worker = (await server.ssrLoadModule("/worker/index.ts")).default;
    const { TrustlessWork } = await server.ssrLoadModule("/worker/trustless.ts");
    const { KATHO } = await server.ssrLoadModule("/src/artist.ts");

    // 1. TrustlessWork.build fails fast on not found when retryNotFound is false
    const origFetch = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = async () => {
      calls++;
      return new Response(JSON.stringify({ message: "Escrow not found" }), { status: 404, headers: { "content-type": "application/json" } });
    };
    try {
      const tw = new TrustlessWork("test-key");
      const t0 = Date.now();
      await assert.rejects(() => tw.build("/escrow/multi-release/fund-escrow", { contractId: "C1" }, { retryNotFound: false }));
      assert.equal(calls, 1, "should not retry not-found when local fallback exists");
      assert.ok(Date.now() - t0 < 500, "should fail fast without sleeping");
    } finally {
      globalThis.fetch = origFetch;
    }

    // 2. passwordAuth accepts email addresses and legacy usernames
    const { env, KV } = memEnv(KATHO.address);
    const post = (body: unknown) => worker.fetch(new Request("https://cename.com.ar/api/auth/password", {
      method: "POST",
      headers: { "content-type": "application/json", "cf-connecting-ip": "192.0.2.10" },
      body: JSON.stringify(body),
    }), env);

    const rEmail = await post({ username: "artista@ejemplo.com", password: "Password123!", mode: "signup" });
    assert.equal(rEmail.status, 200);
    const jEmail: any = await rEmail.json();
    assert.equal(jEmail.ok, true);
    assert.ok(jEmail.address);

    const rEmailIn = await post({ username: "ARTISTA@EJEMPLO.COM", password: "Password123!", mode: "signin" });
    assert.equal(rEmailIn.status, 200);

    const rLegacy = await post({ username: "legacy_user.1", password: "Password123!", mode: "signup" });
    assert.equal(rLegacy.status, 200);

    const rBad = await post({ username: "not an email", password: "Password123!", mode: "signup" });
    assert.equal(rBad.status, 400);

    // 3. setup build skips when all setup txs are recorded without hitting Trustless Work
    const buyer = Keypair.random().publicKey();
    const artist = Keypair.random().publicKey();
    await KV.put("tw:c:100001", JSON.stringify({
      id: 100001, contractId: "C" + "A".repeat(55), engagementId: "cename-100001",
      collector: buyer, artist, title: "Obra", brief: "Brief", total: "10000000", royaltyBps: 500,
      createdAt: 1, deadline: 9999999999, extension: null, extensions: 0, certId: 0,
      txs: { deploy: "h0", fund: "h1", approveBudget: "h2", approveJpg: "h3" },
    }));
    let twCalls = 0;
    globalThis.fetch = async (input) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.includes("trustlesswork.com")) twCalls++;
      throw new Error("unexpected network call: " + url);
    };
    try {
      const res = await worker.fetch(new Request("https://cename.com.ar/api/escrow/tw/100001/build", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ op: "setup", signer: buyer }),
      }), env);
      assert.equal(res.status, 200);
      const body: any = await res.json();
      assert.equal(body.xdr, null);
      assert.equal(twCalls, 0);
    } finally {
      globalThis.fetch = origFetch;
    }
  } finally {
    await server.close();
  }
});
