import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as API from "./api";
import { argDate, groupByMonth, newsletterText, slugify, type AdminCard, type AdminPost, type Post, type PostCard, type PostFields } from "./blog";
import { parseMarkdown, type Block, type Inline } from "./markdown";
import { err, type Lang, type T } from "./i18n";

const locale = (lang: Lang) => (lang === "en" ? "en-US" : "es-AR");
const monthLabel = (lang: Lang) => (d: Date) => { const s = new Intl.DateTimeFormat(locale(lang), { month: "long", year: "numeric", timeZone: "UTC" }).format(d); return s.charAt(0).toUpperCase() + s.slice(1); };
const shortDay = (lang: Lang, ms: number) => new Intl.DateTimeFormat(locale(lang), { day: "numeric", month: "short", timeZone: "UTC" }).format(argDate(ms));
const longDay = (lang: Lang, ms: number) => new Intl.DateTimeFormat(locale(lang), { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(argDate(ms));

async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch {}
  const ta = document.createElement("textarea");
  ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
  document.body.appendChild(ta); ta.select();
  let ok = false; try { ok = document.execCommand("copy"); } catch {}
  ta.remove(); return ok;
}

/** Tooltip: on hover and focus (desktop) or press and hold (phone). */
function Hint({ text, children }: { text: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const stop = () => window.clearTimeout(timer.current);
  const press = () => { stop(); timer.current = window.setTimeout(() => { setOpen(true); timer.current = window.setTimeout(() => setOpen(false), 2200); }, 450); };
  return (
    <span className={`tip blog-tip${open ? " open" : ""}`} onTouchStart={press} onTouchEnd={stop} onTouchMove={stop} onTouchCancel={stop}>
      {children}
      <span className="tip-box" role="tooltip">{text}</span>
    </span>
  );
}

function CopyNewsletter({ t, post }: { t: T; post: { title: string; excerpt: string; slug: string } }) {
  const [done, setDone] = useState(false);
  return (
    <Hint text={t.tipCopy}>
      <button type="button" className="chip" aria-label={t.edCopy} onClick={async () => { if (await copyText(newsletterText(location.origin, post))) { setDone(true); setTimeout(() => setDone(false), 1600); } }}>{done ? `${t.edCopied} ✓` : t.edCopy}</button>
    </Hint>
  );
}

// ---------- markdown view ----------
function Inl({ c }: { c: Inline[] }) {
  return <>{c.map((n, i) => {
    switch (n.t) {
      case "text": return n.v;
      case "b": return <strong key={i}><Inl c={n.c} /></strong>;
      case "i": return <em key={i}><Inl c={n.c} /></em>;
      case "code": return <code key={i}>{n.v}</code>;
      case "img": return <img key={i} src={n.src} alt={n.alt} loading="lazy" />;
      case "a": return /^https?:/i.test(n.href) && !n.href.startsWith(location.origin)
        ? <a key={i} href={n.href} target="_blank" rel="noopener noreferrer"><Inl c={n.c} /></a>
        : <a key={i} href={n.href}><Inl c={n.c} /></a>;
    }
  })}</>;
}
function BlockView({ b }: { b: Block }) {
  switch (b.t) {
    case "h": return b.level === 2 ? <h2><Inl c={b.c} /></h2> : <h3><Inl c={b.c} /></h3>;
    case "p": return <p><Inl c={b.c} /></p>;
    case "quote": return <blockquote><Inl c={b.c} /></blockquote>;
    case "ul": return <ul>{b.items.map((it, i) => <li key={i}><Inl c={it} /></li>)}</ul>;
    case "ol": return <ol>{b.items.map((it, i) => <li key={i}><Inl c={it} /></li>)}</ol>;
    case "hr": return <hr />;
    case "img": return <figure><img src={b.src} alt={b.alt} loading="lazy" />{b.alt && <figcaption>{b.alt}</figcaption>}</figure>;
  }
}
export function Markdown({ src }: { src: string }) {
  const blocks = useMemo(() => parseMarkdown(src), [src]);
  return <div className="post-body">{blocks.map((b, i) => <BlockView key={i} b={b} />)}</div>;
}

function Article({ t, lang, title, cover, date, body }: { t: T; lang: Lang; title: string; cover: string; date?: number | null; body: string }) {
  return (
    <>
      {cover && <img className="post-cover" src={cover} alt="" />}
      <h1 className="h post-title">{title || t.edUntitled}</h1>
      {date ? <p className="small post-date">{longDay(lang, date)}</p> : null}
      <Markdown src={body} />
    </>
  );
}

function BlogCta({ t }: { t: T }) {
  return (
    <aside className="post-cta">
      <h2 className="h">{t.blogCtaH}</h2>
      <div className="post-cta-actions">
        <a className="btn ink" href="/crear?artista=1">{t.blogCtaCreate}</a>
        <a className="btn" href="/artistas">{t.blogCtaExplore}</a>
      </div>
    </aside>
  );
}

// ---------- public ----------
function BlogList({ t, lang, me }: any) {
  const [posts, setPosts] = useState<PostCard[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { document.title = "Blog · CENAME"; API.blogPosts().then(setPosts).catch(() => { setFailed(true); setPosts([]); }); }, []);
  const groups = useMemo(() => groupByMonth(posts || [], monthLabel(lang)), [posts, lang]);
  return (
    <section className="sheet blog-head">
      <p className="label">{t.blogNav.toLowerCase()}</p>
      <h1 className="h">{t.blogTitle}</h1>
      <p className="dir-lede">{t.blogLede}</p>
      {me?.blogAdmin && <p><a className="chip" href="/blog/editor">{t.blogWrite}</a></p>}
      {posts === null ? <p className="mono">{t.loading}</p>
        : failed ? <p className="mono">{t.blogLoadFail}</p>
        : !posts.length ? <p>{t.blogEmpty}</p>
        : groups.map((g) => (
          <div key={g.key} className="blog-month">
            <h2 className="blog-month-h">{g.label}</h2>
            {g.items.map((p) => (
              <a key={p.slug} className="blog-item" href={`/blog/${p.slug}`}>
                {p.cover && <img src={p.cover} alt="" loading="lazy" />}
                <span className="blog-item-text">
                  <b>{p.title}</b>
                  {p.excerpt && <span>{p.excerpt}</span>}
                  <span className="small">{shortDay(lang, p.published_at)}</span>
                </span>
              </a>
            ))}
          </div>
        ))}
    </section>
  );
}

function BlogPostPage({ t, lang, me, slug }: any) {
  const [post, setPost] = useState<Post | null | undefined>(undefined);
  useEffect(() => { API.blogPost(slug).then(setPost).catch(() => setPost(null)); }, [slug]);
  useEffect(() => { if (post) document.title = `${post.title} · CENAME`; }, [post]);
  if (post === undefined) return <section className="sheet"><p className="mono">{t.loading}</p></section>;
  if (!post) return <section className="sheet"><p className="mono">{t.blogNotFound}</p><a href="/blog">{t.blogBack}</a></section>;
  return (
    <>
      <article className="sheet post">
        <p className="post-back"><a href="/blog">{t.blogBack}</a></p>
        {me?.blogAdmin && <p className="post-admin"><a className="chip" href={`/blog/editor?p=${post.id}`}>{t.edWrite}</a><CopyNewsletter t={t} post={post} /></p>}
        <Article t={t} lang={lang} title={post.title} cover={post.cover} date={post.published_at} body={post.body} />
      </article>
      <BlogCta t={t} />
    </>
  );
}

// ---------- editor ----------
const EMPTY: PostFields = { title: "", slug: "", excerpt: "", cover: "", body: "" };
type Save = "saved" | "saving" | "unsaved" | "stale" | "error";

function EditorList({ t, lang, cards }: { t: T; lang: Lang; cards: AdminCard[] }) {
  return (
    <section className="sheet ed">
      <div className="ed-head"><h1 className="h">{t.edPosts}</h1><a className="btn ink" href="/blog/editor?nuevo=1">{t.edNew}</a></div>
      {!cards.length && <p className="small">{t.edEmpty}</p>}
      <ul className="ed-list">
        {cards.map((c) => (
          <li key={c.id}>
            <a className="ed-row" href={`/blog/editor?p=${c.id}`}>
              <b>{c.title || t.edUntitled}</b>
              <span className="small">{c.status === "published" ? `${t.edLive}${c.changed ? ` · ${t.edChanged}` : ""}` : t.edDraft} · {shortDay(lang, c.updated_at)}</span>
            </a>
            {c.status === "published" && c.slug && <CopyNewsletter t={t} post={{ title: c.title, excerpt: "", slug: c.slug }} />}
          </li>
        ))}
      </ul>
    </section>
  );
}

function PostEditor({ t, lang, id: initialId, setToast }: { t: T; lang: Lang; id: string | null; setToast: (x: any) => void }) {
  const [f, setF] = useState<PostFields>(EMPTY);
  const [post, setPost] = useState<AdminPost | null>(null);
  const [ready, setReady] = useState(!initialId);
  const [save, setSave] = useState<Save>("saved");
  const [errMsg, setErrMsg] = useState("");
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [slugTouched, setSlugTouched] = useState(false);
  const [busy, setBusy] = useState("");
  const fRef = useRef(f); fRef.current = f;
  const idRef = useRef<string | null>(initialId);
  const revRef = useRef(0);
  const dirty = useRef(false);
  const inflight = useRef<Promise<void> | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const staleRef = useRef(false);
  const ta = useRef<HTMLTextAreaElement>(null);
  const fileBody = useRef<HTMLInputElement>(null);
  const fileCover = useRef<HTMLInputElement>(null);

  const take = useCallback((p: AdminPost) => { revRef.current = p.updated_at; idRef.current = p.id; setPost(p); }, []);
  useEffect(() => {
    if (!initialId) return;
    API.blogAdminGet(initialId).then((p) => {
      take(p);
      const { title, slug, excerpt, cover, body } = p; setF({ title, slug, excerpt, cover, body });
      setSlugTouched(!!slug && slug !== slugify(title));
      setReady(true);
    }).catch((e) => { setErrMsg(e.message); setReady(true); });
  }, [initialId, take]);

  const empty = (x: PostFields) => !x.title.trim() && !x.body.trim() && !x.excerpt.trim() && !x.cover;
  const persist = useCallback((): Promise<void> => {
    if (inflight.current) return inflight.current;
    const run = (async () => {
      while (dirty.current && !staleRef.current) {
        dirty.current = false;
        const cur = fRef.current;
        if (!idRef.current && empty(cur)) { setSave("saved"); continue; }
        setSave("saving");
        try {
          const p = idRef.current ? await API.blogAdminSave(idRef.current, cur, revRef.current) : await API.blogAdminCreate(cur);
          if (!idRef.current) history.replaceState(null, "", `/blog/editor?p=${p.id}`);
          take(p);
          setSave(dirty.current ? "unsaved" : "saved"); setErrMsg("");
        } catch (e: any) {
          dirty.current = true;
          if (e.code === "stale") { staleRef.current = true; setSave("stale"); }
          else { setSave("error"); setErrMsg(e.message); }
          return;
        }
      }
    })().finally(() => { inflight.current = null; });
    inflight.current = run;
    return run;
  }, [take]);
  const change = (patch: Partial<PostFields>) => {
    const next = { ...fRef.current, ...patch };
    // the link follows the title until someone edits it, and never moves once published
    if ("title" in patch && !slugTouched && !post?.live) next.slug = slugify(next.title);
    fRef.current = next; setF(next);
    dirty.current = true; setSave("unsaved");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { persist(); }, 1500);
  };
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty.current) { e.preventDefault(); e.returnValue = ""; } };
    addEventListener("beforeunload", warn); return () => removeEventListener("beforeunload", warn);
  }, []);
  const flush = async () => { window.clearTimeout(timer.current); await persist(); await inflight.current; };

  const act = async (label: string, fn: () => Promise<AdminPost>) => {
    setBusy(label); window.clearTimeout(timer.current);
    try {
      await flush();
      if (staleRef.current) return;
      const p = await fn();
      take(p); dirty.current = false; setSave("saved"); setErrMsg("");
      const { title, slug, excerpt, cover, body } = p; setF({ title, slug, excerpt, cover, body });
    } catch (e: any) { setErrMsg(e.message); setSave("error"); }
    finally { setBusy(""); }
  };
  const saveNow = async () => { setBusy("save"); window.clearTimeout(timer.current); dirty.current = true; await persist(); await inflight.current; setBusy(""); };
  const publish = () => act("publish", async () => {
    if (!idRef.current) throw new Error(err("need_title"));
    return API.blogAdminPublish(idRef.current!, fRef.current, revRef.current);
  });
  const unpublish = () => act("unpublish", () => API.blogAdminUnpublish(idRef.current!, revRef.current));
  const reload = async () => {
    if (!idRef.current) return;
    const p = await API.blogAdminGet(idRef.current);
    take(p); staleRef.current = false; dirty.current = false; setSave("saved"); setErrMsg("");
    const { title, slug, excerpt, cover, body } = p; setF({ title, slug, excerpt, cover, body });
  };

  // ---- toolbar ----
  const edit = (fn: (sel: string) => { text: string; from?: number; to?: number }) => {
    const el = ta.current; if (!el) return;
    const a = el.selectionStart, b = el.selectionEnd, v = el.value;
    const r = fn(v.slice(a, b));
    change({ body: v.slice(0, a) + r.text + v.slice(b) });
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(a + (r.from ?? r.text.length), a + (r.to ?? r.text.length)); });
  };
  const wrap = (mark: string, ph: string) => edit((s) => { const w = s || ph; return { text: mark + w + mark, from: mark.length, to: mark.length + w.length }; });
  const prefix = (mark: string) => edit((s) => { const lines = (s || "").split("\n").map((l) => (l.startsWith(mark) ? l.slice(mark.length) : mark + l)); return { text: lines.join("\n") }; });
  const link = () => { const url = window.prompt("https://", "https://"); if (url) edit((s) => ({ text: `[${s || url}](${url})` })); };
  const uploadTo = async (file: File | undefined, kind: "cover" | "body") => {
    if (!file) return;
    setBusy("upload");
    try {
      const url = await API.uploadBlogImage(file, kind === "cover" ? { max: 1600, type: "image/jpeg" } : { max: 1400, type: "image/webp" });
      if (kind === "cover") change({ cover: url }); else edit(() => ({ text: `\n\n![](${url})\n\n` }));
    } catch (e: any) { setToast({ msg: e.message, err: true }); }
    finally { setBusy(""); }
  };

  const published = post?.status === "published";
  const canCopy = !!post?.live && published;
  const locked = !!post?.live;
  const status = save === "saving" ? t.edSaving : save === "saved" ? t.edSaved : save === "unsaved" ? t.edUnsaved : save === "stale" ? t.edStale : errMsg;

  if (!ready) return <section className="sheet ed"><p className="mono">{t.loading}</p></section>;
  if (initialId && !post) return <section className="sheet ed"><p className="mono">{errMsg}</p><a href="/blog/editor">{t.edPosts}</a></section>;

  return (
    <section className="sheet ed">
      <div className="ed-bar">
        <a className="ed-back" href="/blog/editor" aria-label={t.edPosts}>←</a>
        <span className={`ed-status ${save}`} role="status">{status}{save === "stale" && <> <button type="button" className="chip" onClick={reload}>{t.edReload}</button></>}</span>
        <span className="ed-actions">
          <Hint text={t.tipSave}><button type="button" className="chip" disabled={!!busy} onClick={saveNow}>{t.edSave}</button></Hint>
          <Hint text={t.tipPublish}><button type="button" className="btn ink ed-publish" disabled={!!busy} onClick={publish}>{t.edPublish}</button></Hint>
          {published && <Hint text={t.tipUnpublish}><button type="button" className="chip" disabled={!!busy} onClick={unpublish}>{t.edUnpublish}</button></Hint>}
          {published && post?.live && <a className="chip" href={`/blog/${post.live.slug}`} target="_blank" rel="noreferrer">{t.edView} ↗</a>}
          {canCopy && <CopyNewsletter t={t} post={post!.live!} />}
        </span>
      </div>

      <input className="ed-title" aria-label={t.edTitle} placeholder={t.edTitle} maxLength={120} value={f.title} onChange={(e) => change({ title: e.target.value })} />
      <Hint text={t.tipSlug}>
        <span className="handle ed-slug"><span className="mono">{location.host}/blog/</span>
          <input aria-label="link" value={f.slug} readOnly={locked} maxLength={80} onChange={(e) => { setSlugTouched(true); change({ slug: slugify(e.target.value, 80) }); }} />
        </span>
      </Hint>
      <Hint text={t.tipExcerpt}><textarea className="ed-excerpt" aria-label={t.edExcerpt} placeholder={t.edExcerpt} rows={2} maxLength={300} value={f.excerpt} onChange={(e) => change({ excerpt: e.target.value })} /></Hint>

      <div className="ed-cover">
        {f.cover ? <img src={f.cover} alt="" /> : null}
        <Hint text={t.tipCover}><button type="button" className="chip" disabled={busy === "upload"} onClick={() => fileCover.current?.click()}>{busy === "upload" ? t.edUploading : t.edCover}</button></Hint>
        {f.cover && <button type="button" className="chip ghost" onClick={() => change({ cover: "" })}>{t.edRemove}</button>}
        <input ref={fileCover} type="file" accept="image/*" hidden onChange={(e) => { uploadTo(e.target.files?.[0], "cover"); e.target.value = ""; }} />
      </div>

      <div className="ed-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "write"} className="chip" onClick={() => setTab("write")}>{t.edWrite}</button>
        <button type="button" role="tab" aria-selected={tab === "preview"} className="chip" onClick={() => setTab("preview")}>{t.edPreview}</button>
      </div>
      {tab === "write" ? (
        <>
          <div className="ed-tools" role="toolbar">
            <Hint text={t.tipH2}><button type="button" className="chip" aria-label={t.tipH2} onClick={() => prefix("## ")}>H2</button></Hint>
            <Hint text={t.tipH3}><button type="button" className="chip" aria-label={t.tipH3} onClick={() => prefix("### ")}>H3</button></Hint>
            <Hint text={t.tipBold}><button type="button" className="chip" aria-label={t.tipBold} onClick={() => wrap("**", "texto")}><b>B</b></button></Hint>
            <Hint text={t.tipItalic}><button type="button" className="chip" aria-label={t.tipItalic} onClick={() => wrap("*", "texto")}><i>I</i></button></Hint>
            <Hint text={t.tipQuote}><button type="button" className="chip" aria-label={t.tipQuote} onClick={() => prefix("> ")}>❝</button></Hint>
            <Hint text={t.tipList}><button type="button" className="chip" aria-label={t.tipList} onClick={() => prefix("- ")}>•</button></Hint>
            <Hint text={t.tipLink}><button type="button" className="chip" aria-label={t.tipLink} onClick={link}>🔗</button></Hint>
            <Hint text={t.tipImage}><button type="button" className="chip" aria-label={t.tipImage} disabled={busy === "upload"} onClick={() => fileBody.current?.click()}>🖼</button></Hint>
            <input ref={fileBody} type="file" accept="image/*" hidden onChange={(e) => { uploadTo(e.target.files?.[0], "body"); e.target.value = ""; }} />
          </div>
          <textarea ref={ta} className="ed-body" aria-label={t.edBody} value={f.body} onChange={(e) => change({ body: e.target.value })}
            onFocus={(e) => { const el = e.currentTarget; setTimeout(() => el.scrollIntoView({ block: "center", behavior: "smooth" }), 300); }} />
        </>
      ) : (
        <div className="post ed-preview"><Article t={t} lang={lang} title={f.title} cover={f.cover} date={post?.published_at} body={f.body} /></div>
      )}
    </section>
  );
}

function BlogEditor(ctx: any) {
  const { t, lang, me, setEnterOpen, setToast } = ctx;
  const [cards, setCards] = useState<AdminCard[] | null>(null);
  const [gate, setGate] = useState<"login" | "denied" | null>(null);
  const q = new URLSearchParams(location.search);
  const id = /^[a-f0-9]{12}$/.test(q.get("p") || "") ? q.get("p") : null;
  const writing = !!id || q.get("nuevo") === "1";
  useEffect(() => {
    document.title = "Editor · CENAME";
    if (writing) { setCards([]); setGate(null); }
    // the server decides: no cookie is 401, another account is 403
    API.blogAdminList().then((c) => { setCards(c); setGate(null); }).catch((e) => { setCards(null); setGate(e.code === "login" ? "login" : "denied"); });
  }, [me.session?.email, me.session?.kind, writing]);
  if (gate === "login") return <section className="sheet ed"><h1 className="h">{t.edPosts}</h1><button type="button" className="btn ink" onClick={() => setEnterOpen(true)}>{t.edEnter}</button></section>;
  if (gate === "denied") return <section className="sheet ed"><p>{t.edNoAccess}</p><a href="/blog">{t.blogBack}</a></section>;
  if (cards === null) return <section className="sheet ed"><p className="mono">{t.loading}</p></section>;
  return writing ? <PostEditor t={t} lang={lang} id={id} setToast={setToast} /> : <EditorList t={t} lang={lang} cards={cards} />;
}

export const isBlogPath = () => /^\/blog(\/|$)/.test(location.pathname);
export function BlogRoute(ctx: any) {
  const path = location.pathname.replace(/\/+$/, "");
  if (path === "/blog") return <BlogList {...ctx} />;
  const rest = decodeURIComponent(path.slice("/blog/".length));
  if (rest === "editor") return <BlogEditor {...ctx} />;
  return <BlogPostPage {...ctx} slug={rest} />;
}
