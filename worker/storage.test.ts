import test from "node:test";
import assert from "node:assert/strict";
import { hashOf, sha256hex, sniffType, storageScope, storeOriginal, resolveDelivery } from "./storage.ts";

const bytes = (s: string) => new TextEncoder().encode(s).buffer as ArrayBuffer;

function fakeEnv(scope = "prod", jwt?: string) {
  const store = new Map<string, { body: Uint8Array; meta: any }>();
  const MEDIA = {
    async put(key: string, body: any, meta: any) { store.set(key, { body: typeof body === "string" ? new TextEncoder().encode(body) : new Uint8Array(body), meta }); },
    async head(key: string) { const v = store.get(key); return v ? { size: v.body.byteLength, httpMetadata: v.meta?.httpMetadata, customMetadata: v.meta?.customMetadata } : null; },
    async get(key: string) { const v = store.get(key); return v ? { arrayBuffer: async () => v.body.buffer.slice(v.body.byteOffset, v.body.byteOffset + v.body.byteLength), text: async () => new TextDecoder().decode(v.body) } : null; },
  };
  return { env: { MEDIA, KV: {}, STORAGE_ENV: scope, PINATA_JWT: jwt } as any, store };
}

test("sniffType accepts images, PDF and ZIP and rejects text", () => {
  assert.equal(sniffType(new TextEncoder().encode("%PDF-1.7"))?.ext, "pdf");
  assert.equal(sniffType(new Uint8Array([0x50, 0x4b, 3, 4, 0]))?.ext, "zip");
  assert.equal(sniffType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))?.ext, "png");
  assert.equal(sniffType(new TextEncoder().encode("hello")), null);
});

test("storage scope separates environments and hash parsing", () => {
  assert.equal(storageScope({} as any), "prod");
  assert.equal(storageScope({ STORAGE_ENV: "staging-tw" } as any), "staging-tw");
  assert.equal(storageScope({ STORAGE_ENV: "../x" } as any), "prod");
  assert.equal(hashOf("sha256:" + "a".repeat(64)), "a".repeat(64));
  assert.equal(hashOf("url:https://x"), "");
});

test("original is stored under the environment prefix and a wrong hash is rejected", async () => {
  const { env, store } = fakeEnv("staging-tw");
  const pdf = bytes("%PDF-1.4 original");
  const sha = await sha256hex(pdf);
  const bad = await storeOriginal(env, "artist", pdf, "b".repeat(64), "a.pdf", "");
  assert.equal(bad.status, 400);
  const ok = await storeOriginal(env, "artist", pdf, "sha256:" + sha, "a.pdf", "");
  assert.equal(ok.status, 200);
  assert.equal(ok.body.cid, null);
  assert.ok(store.has(`orig/staging-tw/${sha}`));
  assert.ok(!store.has(`orig/prod/${sha}`));
  const fixed = await resolveDelivery(env, `https://cename.com.ar/media/orig/staging-tw/${sha}`, "url:x");
  assert.equal(fixed.hash, "sha256:" + sha);
  await assert.rejects(resolveDelivery(env, `https://cename.com.ar/media/orig/staging-tw/${sha}`, "sha256:" + "c".repeat(64)), /hash_mismatch/);
});

test("preview webp links back to the original hash", async () => {
  const { env } = fakeEnv("prod");
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]).buffer as ArrayBuffer;
  const sha = await sha256hex(png);
  await storeOriginal(env, "artist", png, sha, "a.png", "https://cename.com.ar/media/u/artist/abc.webp");
  const fixed = await resolveDelivery(env, "https://cename.com.ar/media/u/artist/abc.webp", "sha256:" + sha);
  assert.equal(fixed.hash, "sha256:" + sha);
});
