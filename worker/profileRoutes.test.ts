// @ts-nocheck
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { Keypair } from "@stellar/stellar-sdk";
import { D1KV, type D1Like } from "./d1kv.ts";
import { parseProfileRoute, profilePath, type ProfileTab } from "../src/profileRoutes.ts";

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


test("artist section routes resolve in Spanish and English", () => {
  assert.deepEqual(parseProfileRoute("/@kathonejo"), { slug: "kathonejo", tab: "profile", lang: null });
  const cases: [string, ProfileTab, "es" | "en"][] = [
    ["/@kathonejo/encargos", "commissions", "es"],
    ["/@kathonejo/commissions", "commissions", "en"],
    ["/@kathonejo/donar", "donate", "es"],
    ["/@kathonejo/donate/", "donate", "en"],
    ["/%40kathonejo/donate", "donate", "en"],
  ];
  for (const [path, tab, lang] of cases) {
    assert.deepEqual(parseProfileRoute(path), { slug: "kathonejo", tab, lang });
    assert.deepEqual(parseProfileRoute(profilePath("kathonejo", tab, lang)), { slug: "kathonejo", tab, lang });
  }
  assert.equal(profilePath("kathonejo", "profile"), "/@kathonejo");
  for (const path of ["/", "/artistas", "/@kathonejo/unknown", "/@kathonejo/donar/extra", "/%E0%A4%A"]) assert.equal(parseProfileRoute(path), null);
});

test("direct artist section links return titles and social metadata", async () => {
  const { createServer } = await import("vite");
  const server = await createServer({ configFile: false, server: { middlewareMode: true, ws: false }, appType: "custom", logLevel: "error" });
  try {
    const worker = (await server.ssrLoadModule("/worker/index.ts")).default;
    const { KATHO } = await server.ssrLoadModule("/src/artist.ts");
    const { env } = memEnv(KATHO.address);
    env.ASSETS = { fetch: async () => new Response('<html><head><title>CENAME</title></head><body></body></html>', { headers: { "content-type": "text/html" } }) };
    const cases = [
      ["/@kathonejo", `${KATHO.name} · CENAME`],
      ["/@kathonejo/encargos", `Encargos · ${KATHO.name} · CENAME`],
      ["/@kathonejo/commissions", `Commissions · ${KATHO.name} · CENAME`],
      ["/@kathonejo/donar", `Donar · ${KATHO.name} · CENAME`],
      ["/@kathonejo/donate", `Donate · ${KATHO.name} · CENAME`],
    ];
    for (const [path, title] of cases) {
      const res = await worker.fetch(new Request("https://cename.com.ar" + path), env);
      assert.equal(res.status, 200, path);
      const html = await res.text();
      assert.ok(html.includes(`<title>${title}</title>`), path + " title: " + html);
      assert.ok(html.includes(`<meta property="og:title" content="${title}"/>`), path + " og:title");
      assert.ok(html.includes(`<meta property="og:url" content="https://cename.com.ar${path}"/>`), path + " og:url");
      assert.ok(html.includes(`<meta name="twitter:title" content="${title}"/>`), path + " twitter:title");
    }
  } finally {
    await server.close();
  }
});
