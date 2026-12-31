import { test } from "node:test";
import assert from "node:assert/strict";
import { D1KV, type D1Like } from "./d1kv.ts";

type Row = { key: string; value: string; expires_at: number | null; metadata: string | null };

class MemoryD1 implements D1Like {
  store = new Map<string, Row>();
  prepare(sql: string) {
    const db = this;
    return {
      bind(...values: unknown[]) {
        return {
          async first<T>() {
            const rows = db.exec(sql, values);
            return (rows[0] as T) ?? null;
          },
          async all<T>() {
            return { results: db.exec(sql, values) as T[] };
          },
          async run() {
            db.exec(sql, values);
            return { success: true };
          },
        };
      },
    };
  }
  exec(sql: string, values: unknown[]): Row[] {
    const s = sql.replace(/\s+/g, " ").trim();
    if (s.startsWith("SELECT value, expires_at FROM kv WHERE key = ? LIMIT 1")) {
      const row = this.store.get(values[0] as string);
      return row ? [row] : [];
    }
    if (s.startsWith("INSERT OR REPLACE INTO kv")) {
      const [key, value, expires_at, metadata] = values as [string, string, number | null, string | null];
      this.store.set(key, { key, value, expires_at, metadata });
      return [];
    }
    if (s.startsWith("DELETE FROM kv WHERE key = ?")) {
      this.store.delete(values[0] as string);
      return [];
    }
    if (s.startsWith("DELETE FROM kv WHERE expires_at IS NOT NULL AND expires_at <= ?")) {
      const now = values[0] as number;
      for (const [k, row] of this.store) {
        if (row.expires_at != null && row.expires_at <= now) this.store.delete(k);
      }
      return [];
    }
    if (s.includes("FROM kv WHERE key >= ? AND key < ?")) {
      const withCursor = s.includes("AND key > ?");
      const start = values[0] as string;
      const end = values[1] as string;
      const after = withCursor ? (values[2] as string) : "";
      const now = (withCursor ? values[3] : values[2]) as number;
      const limit = (withCursor ? values[4] : values[3]) as number;
      const out: Row[] = [];
      for (const row of [...this.store.values()].sort((a, b) => a.key.localeCompare(b.key))) {
        if (row.key < start || row.key >= end) continue;
        if (withCursor && row.key <= after) continue;
        if (row.expires_at != null && row.expires_at <= now) continue;
        out.push(row);
        if (out.length >= limit) break;
      }
      return out;
    }
    throw new Error("unexpected sql: " + s);
  }
}

const t0 = 1_700_000_000_000;

test("get/put text and json", async () => {
  const kv = new D1KV(new MemoryD1(), () => t0);
  assert.equal(await kv.get("missing"), null);
  await kv.put("a", "hello");
  assert.equal(await kv.get("a"), "hello");
  assert.equal(await kv.get("a", "text"), "hello");
  await kv.put("j", JSON.stringify({ n: 3 }));
  assert.deepEqual(await kv.get("j", "json"), { n: 3 });
  assert.deepEqual(await kv.get("j", { type: "json" }), { n: 3 });
});

test("expired rows are invisible on get and list", async () => {
  let now = t0;
  const kv = new D1KV(new MemoryD1(), () => now);
  await kv.put("short", "x", { expirationTtl: 10 });
  await kv.put("keep", "y");
  assert.equal(await kv.get("short"), "x");
  now = t0 + 11_000;
  assert.equal(await kv.get("short"), null);
  const listed = await kv.list({ prefix: "" });
  assert.deepEqual(listed.keys.map((k) => k.name), ["keep"]);
  assert.equal(listed.list_complete, true);
});

test("delete removes a key", async () => {
  const kv = new D1KV(new MemoryD1(), () => t0);
  await kv.put("a", "1");
  await kv.delete("a");
  assert.equal(await kv.get("a"), null);
});

test("list by prefix, cursor and limit", async () => {
  const kv = new D1KV(new MemoryD1(), () => t0);
  await kv.put("profile:ada", "1");
  await kv.put("profile:bea", "2");
  await kv.put("profile:cia", "3");
  await kv.put("other:z", "9");
  const page1 = await kv.list({ prefix: "profile:", limit: 2 });
  assert.deepEqual(page1.keys.map((k) => k.name), ["profile:ada", "profile:bea"]);
  assert.equal(page1.list_complete, false);
  assert.ok(page1.cursor);
  const page2 = await kv.list({ prefix: "profile:", limit: 2, cursor: page1.cursor });
  assert.deepEqual(page2.keys.map((k) => k.name), ["profile:cia"]);
  assert.equal(page2.list_complete, true);
  const all = await kv.list({ prefix: "profile:" });
  assert.equal(all.keys.length, 3);
  assert.equal(all.list_complete, true);
});

test("put stores metadata and list returns it", async () => {
  const kv = new D1KV(new MemoryD1(), () => t0);
  await kv.put("k", "v", { metadata: { src: "test" } });
  const listed = await kv.list({ prefix: "k" });
  assert.deepEqual(listed.keys[0].metadata, { src: "test" });
});

test("bad json get returns null", async () => {
  const kv = new D1KV(new MemoryD1(), () => t0);
  await kv.put("bad", "{nope");
  assert.equal(await kv.get("bad", "json"), null);
});

test("purgeExpired deletes only expired rows", async () => {
  let now = t0;
  const db = new MemoryD1();
  const kv = new D1KV(db, () => now);
  await kv.put("expired", "old", { expirationTtl: 10 });
  await kv.put("live", "ok", { expirationTtl: 60 });
  await kv.put("forever", "stay");
  now = t0 + 15_000;
  await kv.purgeExpired();
  assert.equal(db.store.has("expired"), false);
  assert.equal(db.store.has("live"), true);
  assert.equal(db.store.has("forever"), true);
});

