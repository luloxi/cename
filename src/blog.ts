/** Blog helpers shared by the Worker and the app. */
/** Google accounts that can write blog drafts and publish. Any verified Google account can sign in; this list only opens the blog editor. */
export const BLOG_ADMINS = ["lucianoolivabianco@gmail.com", "kathonejo@gmail.com", "cenameargentina@gmail.com"];
export const isBlogAdminEmail = (email?: string | null) => !!email && BLOG_ADMINS.includes(email.trim().toLowerCase());

export const POST_LIMITS = { title: 120, slug: 80, excerpt: 300, body: 60000, cover: 300 };
/** Paths under /blog that are not articles. */
export const BLOG_RESERVED = new Set(["editor", "nuevo", "new", "feed", "rss", "admin", "api"]);
export const POST_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function slugify(title: string, max = POST_LIMITS.slug): string {
  return title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " y ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, max).replace(/-+$/, "");
}
export const validPostSlug = (s: string) => s.length >= 1 && s.length <= POST_LIMITS.slug && POST_SLUG_RE.test(s) && !BLOG_RESERVED.has(s);

export type PostCard = { slug: string; title: string; excerpt: string; cover: string; published_at: number };
export type Post = PostCard & { id: string; body: string };
/** Working copy: what the editor shows. For a published post it can differ from what is live. */
export type PostFields = { title: string; slug: string; excerpt: string; cover: string; body: string };
export type AdminPost = { id: string; status: "draft" | "published"; updated_at: number; published_at: number | null; changed: boolean; live: PostFields | null } & PostFields;
export type AdminCard = { id: string; status: "draft" | "published"; title: string; slug: string; updated_at: number; published_at: number | null; changed: boolean };

export const postUrl = (origin: string, slug: string) => `${origin.replace(/\/+$/, "")}/blog/${slug}`;
/** What the newsletter needs, and nothing else: title, excerpt, clean link. */
export const newsletterText = (origin: string, p: { title: string; excerpt: string; slug: string }) => [p.title, p.excerpt, postUrl(origin, p.slug)].filter(Boolean).join("\n");

/** Groups published posts by month, newest first: the month label appears once, with its posts below. */
export function groupByMonth<T extends { published_at: number }>(posts: T[], label: (d: Date) => string): { key: string; label: string; items: T[] }[] {
  const out: { key: string; label: string; items: T[] }[] = [];
  for (const p of posts) {
    const d = new Date(p.published_at - 3 * 3600_000); // Argentina is UTC-3: read the UTC fields of the shifted date
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    let g = out[out.length - 1];
    if (!g || g.key !== key) { g = { key, label: label(d), items: [] }; out.push(g); }
    g.items.push(p);
  }
  return out;
}

/** Calendar date in Argentina time (UTC-3), as the UTC fields of a shifted Date. */
export const argDate = (ms: number) => new Date(ms - 3 * 3600_000);
