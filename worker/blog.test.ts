import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { blogApi, blogHtml, cleanFields, isBlogAdmin, type BlogEnv, type BlogSession } from "./blog.ts";

// A D1 stand-in on node:sqlite, with the same posts table as worker/schema.sql.
function makeEnv(): BlogEnv & { kv: Map<string, string>; puts: string[] } {
  const db = new DatabaseSync(":memory:");
  const { readFileSync } = process.getBuiltinModule("node:fs");
  db.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
  const kv = new Map<string, string>(), puts: string[] = [];
  const prepare = (sql: string) => {
    const bound = (v: any[]) => ({
      first: async () => (db.prepare(sql).get(...v) as any) ?? null,
      all: async () => ({ results: db.prepare(sql).all(...v) as any[] }),
      run: async () => { db.prepare(sql).run(...v); },
    });
    return { ...bound([]), bind: (...v: any[]) => bound(v) };
  };
  const media = { put: async (k: string) => { puts.push(k); } };
  return { DB: { prepare } as any, KV: { get: async (k) => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); } }, MEDIA: media as any, kv, puts };
}
const LUCI: BlogSession = { kind: "google", email: "lucianoolivabianco@gmail.com" };
const KATHO: BlogSession = { kind: "google", email: "kathonejo@gmail.com" };
const CENAME: BlogSession = { kind: "google", email: "cenameargentina@gmail.com" };
const OTHER: BlogSession = { kind: "google", email: "otra@gmail.com" };
const call = async (env: BlogEnv, s: BlogSession, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
  const url = new URL("https://cename.com.ar" + path);
  const req = new Request(url, { method, headers: { "content-type": "application/json", "cf-connecting-ip": "1.2.3.4", ...headers }, body: body === undefined ? undefined : body instanceof Uint8Array ? body : JSON.stringify(body) });
  const res = (await blogApi(req, env, url, s))!;
  return { status: res.status, json: (await res.json()) as any };
};
const f = (o: Partial<Record<string, string>> = {}) => ({ title: "Mi nota", slug: "mi-nota", excerpt: "Bajada", cover: "", body: "Hola **mundo**", ...o });

test("only a verified Google session on the allowlist is an editor", () => {
  assert.equal(isBlogAdmin(LUCI), true);
  assert.equal(isBlogAdmin(KATHO), true);
  assert.equal(isBlogAdmin(CENAME), true);
  assert.equal(isBlogAdmin(OTHER), false);
  assert.equal(isBlogAdmin(null), false);
  assert.equal(isBlogAdmin({ kind: "wallet", email: "lucianoolivabianco@gmail.com" }), false);
  assert.equal(isBlogAdmin({ kind: "password", email: "kathonejo@gmail.com" }), false);
});

test("editor endpoints answer 401 without a session and 403 to other accounts", async () => {
  const env = makeEnv();
  for (const [m, p, b] of [["GET", "/api/blog/admin"], ["POST", "/api/blog/admin", f()], ["GET", "/api/blog/admin/aaaaaaaaaaaa"], ["PUT", "/api/blog/admin/aaaaaaaaaaaa", f()], ["POST", "/api/blog/admin/aaaaaaaaaaaa/publish", f()], ["POST", "/api/blog/admin/upload"]] as const) {
    assert.equal((await call(env, null, m, p, b)).status, 401, `${m} ${p} anonymous`);
    assert.equal((await call(env, OTHER, m, p, b)).status, 403, `${m} ${p} other account`);
  }
  assert.equal((await env.DB.prepare("SELECT id FROM posts LIMIT 1").bind().first()), null);
});

test("other accounts are rate limited per IP, the two editors never are", async () => {
  const env = makeEnv();
  let last = 0;
  for (let i = 0; i < 25; i++) last = (await call(env, OTHER, "POST", "/api/blog/admin", f())).status;
  assert.equal(last, 429);
  for (let i = 0; i < 40; i++) assert.equal((await call(env, LUCI, "POST", "/api/blog/admin", f({ title: `t${i}` }))).status, 200);
});

test("drafts never reach the public endpoints", async () => {
  const env = makeEnv();
  const c = await call(env, KATHO, "POST", "/api/blog/admin", f());
  assert.equal(c.status, 200);
  assert.equal(c.json.status, "draft");
  assert.deepEqual((await call(env, null, "GET", "/api/blog/posts")).json.posts, []);
  assert.equal((await call(env, null, "GET", "/api/blog/posts/mi-nota")).status, 404);
  const html = await blogHtml(env, new URL("https://cename.com.ar/blog/mi-nota"), async () => "<html><head><title>x</title></head></html>");
  assert.equal(html.status, 404);
});

test("publish, edit as draft, republish, unpublish", async () => {
  const env = makeEnv();
  const c = (await call(env, LUCI, "POST", "/api/blog/admin", f())).json;
  const pub = await call(env, LUCI, "POST", `/api/blog/admin/${c.id}/publish`, { ...f(), rev: c.updated_at });
  assert.equal(pub.status, 200);
  assert.equal(pub.json.status, "published");
  assert.ok(pub.json.published_at);
  const list = (await call(env, null, "GET", "/api/blog/posts")).json.posts;
  assert.equal(list.length, 1);
  assert.equal(list[0].title, "Mi nota");
  assert.equal(list[0].body, undefined);
  assert.equal((await call(env, null, "GET", "/api/blog/posts/mi-nota")).json.body, "Hola **mundo**");

  // autosave while published touches the working copy only
  const saved = await call(env, KATHO, "PUT", `/api/blog/admin/${c.id}`, { ...f({ title: "Nuevo título", slug: "otro-link" }), rev: pub.json.updated_at });
  assert.equal(saved.json.changed, true);
  assert.equal(saved.json.title, "Nuevo título");
  assert.equal(saved.json.slug, "mi-nota", "the link is locked once published");
  assert.equal((await call(env, null, "GET", "/api/blog/posts/mi-nota")).json.title, "Mi nota");
  const again = await call(env, KATHO, "POST", `/api/blog/admin/${c.id}/publish`, { ...f({ title: "Nuevo título" }), rev: saved.json.updated_at });
  assert.equal((await call(env, null, "GET", "/api/blog/posts/mi-nota")).json.title, "Nuevo título");
  assert.equal(again.json.published_at, pub.json.published_at, "first publish date is kept");

  const off = await call(env, LUCI, "POST", `/api/blog/admin/${c.id}/unpublish`, { rev: again.json.updated_at });
  assert.equal(off.json.status, "draft");
  assert.equal((await call(env, null, "GET", "/api/blog/posts/mi-nota")).status, 404);
  assert.equal((await call(env, LUCI, "GET", `/api/blog/admin/${c.id}`)).json.title, "Nuevo título");
});

test("a save on top of an older version is refused, and slugs are unique", async () => {
  const env = makeEnv();
  const a = (await call(env, LUCI, "POST", "/api/blog/admin", f())).json;
  const s1 = await call(env, LUCI, "PUT", `/api/blog/admin/${a.id}`, { ...f({ body: "uno" }), rev: a.updated_at });
  assert.equal(s1.status, 200);
  const stale = await call(env, KATHO, "PUT", `/api/blog/admin/${a.id}`, { ...f({ body: "dos" }), rev: a.updated_at });
  assert.equal(stale.status, 409);
  assert.equal(stale.json.error, "stale");
  assert.equal(stale.json.post.body, "uno");
  assert.equal((await call(env, LUCI, "POST", `/api/blog/admin/${a.id}/publish`, { ...f(), rev: s1.json.updated_at })).status, 200);
  const b = (await call(env, LUCI, "POST", "/api/blog/admin", f())).json;
  const clash = await call(env, LUCI, "POST", `/api/blog/admin/${b.id}/publish`, { ...f(), rev: b.updated_at });
  assert.equal(clash.status, 409);
  assert.equal(clash.json.error, "slug_taken");
});

test("publishing needs a title, a link and text; bad input is refused", async () => {
  const env = makeEnv();
  const a = (await call(env, LUCI, "POST", "/api/blog/admin", f())).json;
  assert.equal((await call(env, LUCI, "POST", `/api/blog/admin/${a.id}/publish`, f({ title: "" }))).json.error, "need_title");
  assert.equal((await call(env, LUCI, "POST", `/api/blog/admin/${a.id}/publish`, f({ slug: "" }))).json.error, "need_slug");
  assert.equal((await call(env, LUCI, "POST", `/api/blog/admin/${a.id}/publish`, f({ body: "  " }))).json.error, "need_body");
  assert.equal((await call(env, LUCI, "POST", `/api/blog/admin/${a.id}/publish`, f({ slug: "editor" }))).json.error, "bad_slug");
  assert.equal((await call(env, LUCI, "PUT", `/api/blog/admin/${a.id}`, f({ cover: "javascript:alert(1)" }))).json.error, "bad_cover");
  assert.equal(typeof cleanFields({ title: "x", body: "y", cover: "/media/blog/a.jpg" }, null), "object");
});

test("uploads: images only, small, editors only", async () => {
  const env = makeEnv();
  assert.equal((await call(env, LUCI, "POST", "/api/blog/admin/upload", new Uint8Array(10), { "content-type": "text/html" })).status, 400);
  assert.equal((await call(env, LUCI, "POST", "/api/blog/admin/upload", new Uint8Array(2 * 1024 * 1024), { "content-type": "image/jpeg" })).status, 413);
  const ok = await call(env, LUCI, "POST", "/api/blog/admin/upload", new Uint8Array(10), { "content-type": "image/jpeg" });
  assert.match(ok.json.url, /^\/media\/blog\/[a-f0-9]+\.jpg$/);
  assert.equal(env.puts.length, 1);
});

test("a published article gets its own title, description, image and canonical link", async () => {
  const env = makeEnv();
  const a = (await call(env, LUCI, "POST", "/api/blog/admin", f({ title: 'Comillas "dobles" & más', cover: "/media/blog/x.jpg" }))).json;
  await call(env, LUCI, "POST", `/api/blog/admin/${a.id}/publish`, { ...f({ title: 'Comillas "dobles" & más', cover: "/media/blog/x.jpg" }), rev: a.updated_at });
  const shell = '<html><head><title>CENAME</title><meta property="og:title" content="old"/><link rel="canonical" href="https://cename.com.ar/"/></head><body></body></html>';
  const res = await blogHtml(env, new URL("https://cename.com.ar/blog/mi-nota?utm_source=boletin"), async () => shell);
  const html = await res.text();
  assert.equal(res.status, 200);
  assert.match(html, /<title>Comillas &quot;dobles&quot; &amp; más · CENAME<\/title>/);
  assert.match(html, /og:image" content="https:\/\/cename.com.ar\/media\/blog\/x.jpg"/);
  assert.match(html, /og:type" content="article"/);
  assert.match(html, /rel="canonical" href="https:\/\/cename.com.ar\/blog\/mi-nota"/);
  assert.equal((html.match(/og:title/g) || []).length, 1);
  const editor = await (await blogHtml(env, new URL("https://cename.com.ar/blog/editor"), async () => shell)).text();
  assert.match(editor, /name="robots" content="noindex"/);
});

test("cenameargentina can write drafts and publish, like Katho", async () => {
  const env = makeEnv();
  const c = await call(env, CENAME, "POST", "/api/blog/admin", f({ slug: "nota-cename" }));
  assert.equal(c.status, 200);
  assert.equal((await call(env, CENAME, "PUT", `/api/blog/admin/${c.json.id}`, { ...f({ slug: "nota-cename", body: "borrador" }), rev: c.json.updated_at })).status, 200);
  assert.equal((await call(env, CENAME, "GET", "/api/blog/admin")).status, 200);
  assert.deepEqual((await call(env, null, "GET", "/api/blog/posts")).json.posts, []);
  assert.equal((await call(env, CENAME, "POST", `/api/blog/admin/${c.json.id}/publish`, f({ slug: "nota-cename", body: "borrador" }))).status, 200);
  assert.equal((await call(env, null, "GET", "/api/blog/posts/nota-cename")).status, 200);
  assert.equal(isBlogAdmin({ kind: "password", email: "cenameargentina@gmail.com" }), false);
});
