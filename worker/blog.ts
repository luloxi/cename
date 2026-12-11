// Blog: public reads, an editor API restricted to two Google accounts, and the HTML shell with link-preview tags.
import { POST_LIMITS, isBlogAdminEmail, validPostSlug, type AdminCard, type AdminPost, type Post, type PostCard, type PostFields } from "../src/blog.ts";
import { plainText } from "../src/markdown.ts";

export type BlogSession = { email?: string; kind?: "wallet" | "google" | "password" } | null;
export type BlogEnv = { DB: D1Database; KV: { get(k: string): Promise<string | null>; put(k: string, v: string, o?: { expirationTtl?: number }): Promise<void> }; MEDIA: R2Bucket };

const json = (d: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(d), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...headers } });
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const rid = () => [...crypto.getRandomValues(new Uint8Array(6))].map((b) => b.toString(16).padStart(2, "0")).join("");

/** Only a verified Google sign-in (the session email comes from a checked Google token) on the allowlist. */
export const isBlogAdmin = (s: BlogSession) => !!s && s.kind === "google" && isBlogAdminEmail(s.email);

const WRITES_PER_MIN = 20;
/** Per-IP limit for write endpoints. The blog editor accounts never reach it. Without a cookie there is nothing to count, so it is a plain 401. */
async function throttled(env: BlogEnv, ip: string): Promise<boolean> {
  const k = `rl:blog:${ip}`;
  const n = Number((await env.KV.get(k)) || 0);
  if (n >= WRITES_PER_MIN) return true;
  await env.KV.put(k, String(n + 1), { expirationTtl: 60 });
  return false;
}

type Row = { id: string; slug: string | null; title: string; excerpt: string; cover: string; body: string; status: "draft" | "published"; draft: string | null; created_at: number; updated_at: number; published_at: number | null };
const COLS = "id, slug, title, excerpt, cover, body, status, draft, created_at, updated_at, published_at";
const liveOf = (r: Row): PostFields => ({ title: r.title, slug: r.slug || "", excerpt: r.excerpt, cover: r.cover, body: r.body });
const same = (a: PostFields, b: PostFields) => a.title === b.title && a.slug === b.slug && a.excerpt === b.excerpt && a.cover === b.cover && a.body === b.body;
function workingOf(r: Row): PostFields {
  if (!r.draft) return liveOf(r);
  try { return { ...liveOf(r), ...(JSON.parse(r.draft) as Partial<PostFields>) }; } catch { return liveOf(r); }
}
function adminPost(r: Row): AdminPost {
  const w = workingOf(r), live = r.slug ? liveOf(r) : null;
  return { id: r.id, status: r.status, updated_at: r.updated_at, published_at: r.published_at, changed: r.status === "published" ? !same(w, liveOf(r)) : false, live, ...w };
}
const adminCard = (r: Row): AdminCard => { const p = adminPost(r); return { id: p.id, status: p.status, title: p.title, slug: p.slug, updated_at: p.updated_at, published_at: p.published_at, changed: p.changed }; };

/** Trims and bounds the editable fields. Returns an error code for the first thing that is off. */
export function cleanFields(b: unknown, lockedSlug: string | null): PostFields | string {
  const o = (b && typeof b === "object" ? b : {}) as Record<string, unknown>;
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\r\n?/g, "\n").trim() : "").slice(0, max);
  const f: PostFields = {
    title: str(o.title, POST_LIMITS.title).replace(/\s+/g, " "),
    slug: lockedSlug ?? str(o.slug, POST_LIMITS.slug).toLowerCase(),
    excerpt: str(o.excerpt, POST_LIMITS.excerpt).replace(/\s+/g, " "),
    cover: str(o.cover, POST_LIMITS.cover),
    body: typeof o.body === "string" ? o.body.replace(/\r\n?/g, "\n").slice(0, POST_LIMITS.body) : "",
  };
  if (typeof o.body === "string" && o.body.length > POST_LIMITS.body) return "too_long";
  if (f.cover && !/^\/media\/blog\/[A-Za-z0-9._-]+$/.test(f.cover) && !/^https:\/\/[^\s]+$/.test(f.cover)) return "bad_cover";
  if (f.slug && !validPostSlug(f.slug)) return "bad_slug";
  return f;
}

async function byId(env: BlogEnv, id: string): Promise<Row | null> {
  return env.DB.prepare(`SELECT ${COLS} FROM posts WHERE id = ? LIMIT 1`).bind(id).first<Row>();
}
const IMG = /^image\/(webp|png|jpeg|gif)$/;

export async function blogApi(req: Request, env: BlogEnv, url: URL, session: BlogSession): Promise<Response | null> {
  const p = url.pathname, method = req.method;
  if (!p.startsWith("/api/blog/")) return null;
  let m: RegExpMatchArray | null;

  // ---- public: published only, never drafts ----
  if (p === "/api/blog/posts" && method === "GET") {
    const { results } = await env.DB.prepare("SELECT slug, title, excerpt, cover, published_at FROM posts WHERE status = 'published' ORDER BY published_at DESC LIMIT 200").all<PostCard>();
    return json({ posts: results });
  }
  if ((m = p.match(/^\/api\/blog\/posts\/([a-z0-9-]{1,80})$/)) && method === "GET") {
    const post = await env.DB.prepare("SELECT id, slug, title, excerpt, cover, body, published_at FROM posts WHERE slug = ? AND status = 'published' LIMIT 1").bind(m[1]).first<Post>();
    return post ? json(post) : json({ error: "not_found" }, 404);
  }

  // ---- editor: Google sign-in of the two allowed accounts, checked here and not only in the UI ----
  if (!p.startsWith("/api/blog/admin")) return json({ error: "not_found" }, 404);
  if (!isBlogAdmin(session)) {
    if (!session) return json({ error: "login" }, 401);
    if (method !== "GET" && (await throttled(env, req.headers.get("cf-connecting-ip") || "x"))) return json({ error: "too_many" }, 429);
    return json({ error: "forbidden" }, 403);
  }

  if (p === "/api/blog/admin" && method === "GET") {
    const { results } = await env.DB.prepare(`SELECT ${COLS} FROM posts ORDER BY updated_at DESC LIMIT 200`).all<Row>();
    return json({ posts: results.map(adminCard) });
  }
  if (p === "/api/blog/admin" && method === "POST") {
    const f = cleanFields(await req.json().catch(() => ({})), null);
    if (typeof f === "string") return json({ error: f }, 400);
    const now = Date.now(), id = rid();
    await env.DB.prepare("INSERT INTO posts (id, slug, title, excerpt, cover, body, status, draft, created_at, updated_at, published_at) VALUES (?, NULL, '', '', '', '', 'draft', ?, ?, ?, NULL)")
      .bind(id, JSON.stringify(f), now, now).run();
    return json(adminPost((await byId(env, id))!));
  }
  if (p === "/api/blog/admin/upload" && method === "POST") {
    const type = (req.headers.get("content-type") || "").split(";")[0].trim();
    if (!IMG.test(type)) return json({ error: "bad_type" }, 400);
    const body = await req.arrayBuffer();
    if (body.byteLength > 1.5 * 1024 * 1024) return json({ error: "too_big" }, 413);
    const key = `blog/${rid()}${rid()}.${type.split("/")[1] === "jpeg" ? "jpg" : type.split("/")[1]}`;
    await env.MEDIA.put(key, body, { httpMetadata: { contentType: type, cacheControl: "public, max-age=31536000, immutable" } });
    return json({ url: `/media/${key}` });
  }

  m = p.match(/^\/api\/blog\/admin\/([a-f0-9]{12})(?:\/(publish|unpublish))?$/);
  if (!m) return json({ error: "not_found" }, 404);
  const row = await byId(env, m[1]);
  if (!row) return json({ error: "not_found" }, 404);
  const action = m[2];
  if (method === "GET" && !action) return json(adminPost(row));

  // Optimistic check: a save made on top of an older version (another phone, another editor) is refused, not silently overwritten.
  const body = (await req.json().catch(() => ({}))) as { rev?: number } & Record<string, unknown>;
  if (typeof body.rev === "number" && body.rev !== row.updated_at) return json({ error: "stale", post: adminPost(row) }, 409);
  const now = Math.max(Date.now(), row.updated_at + 1);

  if (method === "PUT" && !action) {
    const f = cleanFields(body, row.slug);
    if (typeof f === "string") return json({ error: f }, 400);
    await env.DB.prepare("UPDATE posts SET draft = ?, updated_at = ? WHERE id = ?").bind(JSON.stringify(f), now, row.id).run();
    return json(adminPost((await byId(env, row.id))!));
  }
  if (method === "POST" && action === "publish") {
    const f = cleanFields("title" in body ? body : workingOf(row), row.slug);
    if (typeof f === "string") return json({ error: f }, 400);
    if (!f.title) return json({ error: "need_title" }, 400);
    if (!f.slug) return json({ error: "need_slug" }, 400);
    if (!f.body.trim()) return json({ error: "need_body" }, 400);
    try {
      await env.DB.prepare("UPDATE posts SET slug = ?, title = ?, excerpt = ?, cover = ?, body = ?, status = 'published', draft = NULL, updated_at = ?, published_at = COALESCE(published_at, ?) WHERE id = ?")
        .bind(f.slug, f.title, f.excerpt, f.cover, f.body, now, now, row.id).run();
    } catch (e: any) {
      if (/UNIQUE/i.test(String(e?.message || e))) return json({ error: "slug_taken" }, 409);
      throw e;
    }
    return json(adminPost((await byId(env, row.id))!));
  }
  if (method === "POST" && action === "unpublish") {
    await env.DB.prepare("UPDATE posts SET status = 'draft', draft = ?, updated_at = ? WHERE id = ?").bind(JSON.stringify(workingOf(row)), now, row.id).run();
    return json(adminPost((await byId(env, row.id))!));
  }
  return json({ error: "not_found" }, 404);
}

// ---- HTML: the app shell with its own title and link-preview tags ----
const BLOG_TITLE = "Blog · CENAME";
const BLOG_DESC = "Noticias de CENAME: artistas, encargos con pago por etapas y novedades de la plataforma.";

type Meta = { title: string; desc: string; page: string; image: string; type: "website" | "article"; noindex?: boolean; published?: number };
function withMeta(html: string, m: Meta): string {
  const tags = `${m.noindex ? '<meta name="robots" content="noindex"/>\n' : `<link rel="canonical" href="${esc(m.page)}"/>\n`}<meta name="description" content="${esc(m.desc)}"/>
<meta property="og:type" content="${m.type}"/>
<meta property="og:site_name" content="CENAME"/>
<meta property="og:title" content="${esc(m.title)}"/>
<meta property="og:description" content="${esc(m.desc)}"/>
<meta property="og:url" content="${esc(m.page)}"/>
<meta property="og:image" content="${esc(m.image)}"/>
${m.published ? `<meta property="article:published_time" content="${new Date(m.published).toISOString()}"/>\n` : ""}<meta name="twitter:card" content="summary_large_image"/>
<meta name="twitter:title" content="${esc(m.title)}"/>
<meta name="twitter:description" content="${esc(m.desc)}"/>
<meta name="twitter:image" content="${esc(m.image)}"/>
`;
  return html.replace(/<title>[^<]*<\/title>/, `<title>${esc(m.title)}</title>`)
    .replace(/<meta property="og:[^"]+" content="[^"]*"\s*\/?>/g, "").replace(/<meta name="(description|twitter:[^"]+)" content="[^"]*"\s*\/?>/g, "").replace(/<link rel="canonical"[^>]*>/g, "")
    .replace("</head>", `${tags}</head>`);
}
const absolute = (origin: string, u: string) => (!u ? `${origin}/og-cename.jpg` : /^https?:\/\//i.test(u) ? u : origin + (u.startsWith("/") ? u : `/${u}`));
const htmlRes = (body: string, status: number, cache: string) => new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": cache } });

export async function blogHtml(env: BlogEnv, url: URL, shell: () => Promise<string>): Promise<Response> {
  const origin = url.origin;
  const path = url.pathname.replace(/\/+$/, "");
  const html = await shell();
  if (path === "/blog") return htmlRes(withMeta(html, { title: BLOG_TITLE, desc: BLOG_DESC, page: `${origin}/blog`, image: `${origin}/og-cename.jpg`, type: "website" }), 200, "public, max-age=60");
  const slug = path.replace(/^\/blog\//, "");
  if (slug === "editor" || slug.startsWith("editor/")) return htmlRes(withMeta(html, { title: "Editor · CENAME", desc: "", page: `${origin}/blog/editor`, image: `${origin}/og-cename.jpg`, type: "website", noindex: true }), 200, "no-store");
  const post = validPostSlug(slug) ? await env.DB.prepare("SELECT slug, title, excerpt, cover, body, published_at FROM posts WHERE slug = ? AND status = 'published' LIMIT 1").bind(slug).first<Post>() : null;
  if (!post) return htmlRes(withMeta(html, { title: BLOG_TITLE, desc: BLOG_DESC, page: `${origin}/blog`, image: `${origin}/og-cename.jpg`, type: "website", noindex: true }), 404, "no-store");
  return htmlRes(withMeta(html, {
    title: `${post.title} · CENAME`, desc: post.excerpt || plainText(post.body), page: `${origin}/blog/${post.slug}`,
    image: absolute(origin, post.cover), type: "article", published: post.published_at,
  }), 200, "public, max-age=60");
}
