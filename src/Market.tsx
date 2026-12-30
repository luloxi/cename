import { useEffect, useMemo, useState } from "react";
import { SafeImg, imageSrc } from "./SafeImg";
import * as API from "./api";
import { Price, useRate } from "./Price";
import { withRate } from "./currency";
import { kindLabel, type DirCard } from "./directory";
import { applyFilters, buildCatalog, categoriesOf, featuredOf, techniqueOf, type ListFilters, type MarketItem } from "./market";
import type { Lang, T } from "./i18n";

export const EXPLORE = "/explorar";

const pct = (n: number, lang: Lang) => `${n.toLocaleString(lang === "en" ? "en-US" : "es-AR", { maximumFractionDigits: 2 })}%`;
const PAGE = 24;

function useCards() {
  const [cards, setCards] = useState<DirCard[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { API.directory().then(setCards).catch(() => { setFailed(true); setCards([]); }); }, []);
  return { cards, failed };
}

function Pic({ src, alt, fallback, eager }: { src: string; alt: string; fallback: string; eager?: boolean }) {
  const [bad, setBad] = useState(false);
  useEffect(() => setBad(false), [src]);
  return src && !bad ? <SafeImg src={imageSrc(src)} alt={alt} loading={eager ? "eager" : "lazy"} decoding="async" onError={() => setBad(true)} fallback={<span className="ex-none" aria-hidden>{fallback.charAt(0)}</span>} /> : <span className="ex-none" aria-hidden>{fallback.charAt(0)}</span>;
}

function Art({ it, lang, eager }: { it: MarketItem; lang: Lang; eager?: boolean }) {
  return (
    <article className="ex-art">
      <a className="ex-pic" href={it.href} aria-hidden tabIndex={-1}><Pic src={it.img} alt="" fallback={it.title} eager={eager} /></a>
      <div className="ex-art-body">
        <div className="ex-art-line"><h3><a href={it.href}>{it.title}</a></h3><span className="ex-price"><Price offer={it} lang={lang} /></span></div>
        <p className="ex-by"><a href={it.profileHref}>{it.artist}</a>{it.medium && <span>{it.medium}</span>}</p>
      </div>
    </article>
  );
}

type View = { tipo: string | null; q: string; all: boolean; orden: string; precio: string; tecnica: string; artista: string; vista: "lista" | "grilla" };
const readView = (): View => {
  const p = new URLSearchParams(location.search);
  return {
    tipo: p.get("tipo"), q: (p.get("q") || "").trim(), all: p.get("ver") === "todo",
    orden: p.get("orden") || "", precio: p.get("precio") || "", tecnica: p.get("tecnica") || "", artista: p.get("artista") || "",
    vista: p.get("vista") === "grilla" ? "grilla" : "lista",
  };
};
const hrefFor = (v: Partial<View>) => {
  const p = new URLSearchParams();
  if (v.tipo) p.set("tipo", v.tipo);
  if (v.q) p.set("q", v.q);
  if (v.all && !v.tipo && !v.q) p.set("ver", "todo");
  for (const k of ["orden", "precio", "tecnica", "artista"] as const) if (v[k]) p.set(k, v[k]!);
  if (v.vista === "grilla") p.set("vista", "grilla");
  const s = p.toString();
  return EXPLORE + (s ? `?${s}` : "");
};

function SearchBox({ t, initial, tipo, onGo }: { t: T; initial: string; tipo: string | null; onGo: (href: string, top: boolean) => void }) {
  const [q, setQ] = useState(initial);
  useEffect(() => setQ(initial), [initial]);
  return (
    <form className="ex-search" role="search" onSubmit={(e) => { e.preventDefault(); const s = q.trim(); onGo(hrefFor(s ? { q: s, tipo } : { all: true }), true); }}>
      <svg viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 5 5" /></svg>
      <label className="sr" htmlFor="ex-q">{t.exSearchLabel}</label>
      <input id="ex-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.exSearchPh} enterKeyHint="search" />
      <button type="submit">{t.exSearchBtn}</button>
    </form>
  );
}

export function Market({ t, lang }: { t: T; lang: Lang }) {
  const { cards, failed } = useCards();
  const [view, setView] = useState<View>(readView);
  const [limit, setLimit] = useState(PAGE);
  useEffect(() => { const f = () => { setView(readView()); }; addEventListener("popstate", f); return () => removeEventListener("popstate", f); }, []);
  const go = (href: string, top: boolean) => {
    if (href !== location.pathname + location.search) history.pushState(null, "", href);
    setView(readView()); setLimit(PAGE);
    if (top) window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  };
  const rate = useRate();
  const items = useMemo(() => buildCatalog(cards || []).map((it) => withRate(it, rate)), [cards, rate]);
  const cats = useMemo(() => categoriesOf(items), [items]);
  const active = view.tipo && cats.some((c) => c.id === view.tipo) ? view.tipo : null;
  const listed = !!(active || view.q || view.all || view.tipo);
  useEffect(() => {
    document.title = `${t.mkNav} · CENAME`;
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [lang, listed]);
  const artists = useMemo(() => { const m = new Map<string, string>(); for (const it of items) m.set(it.slug, it.artist); return [...m]; }, [items]);
  const filters: ListFilters = { kind: active, query: view.q, orden: view.orden, precio: view.precio, tecnica: view.tecnica, artista: view.artista, lang };
  const results = useMemo(() => applyFilters(items, filters), [items, active, view.q, view.orden, view.precio, view.tecnica, view.artista, lang]);
  const hasFilters = !!(view.orden || view.precio || view.tecnica || view.artista);
  const featured = useMemo(() => featuredOf(items), [items]);
  const rows = useMemo(() => {
    const out = cats.map((c) => ({ id: c.id, label: kindLabel(c.id, lang), count: c.count, items: items.filter((i) => i.kinds.includes(c.id)).slice(0, 8) }));
    const other = items.filter((i) => !i.kinds.length);
    if (other.length) out.push({ id: "", label: t.exOthers, count: other.length, items: other.slice(0, 8) });
    return out;
  }, [cats, items, lang, t]);
  const link = (href: string, top: boolean, cls: string, children: any, extra: any = {}) => (
    <a href={href} className={cls} onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; e.preventDefault(); go(href, top); }} {...extra}>{children}</a>
  );
  const setF = (k: keyof View, v: string) => go(hrefFor({ ...view, [k]: v }), false);
  const title = active ? kindLabel(active, lang) : view.q ? t.exResultsFor(view.q) : t.exAllTitle;
  const catNav = (
    <nav className="ex-catnav" aria-label={t.dirKindsLabel}>
      {link(hrefFor({ all: true, q: view.q }), true, !active && (listed || view.all) && !view.q ? "on" : !active && view.all ? "on" : "", <>{t.dirAll} <small>{items.length}</small></>, { "aria-current": !active && view.all ? "page" : undefined })}
      {cats.map((c) => link(hrefFor({ tipo: c.id, q: view.q }), true, active === c.id ? "on" : "", <span key={c.id}>{kindLabel(c.id, lang)} <small>{c.count}</small></span>, { "aria-current": active === c.id ? "page" : undefined }))}
    </nav>
  );

  if (!listed) return (
    <div className="ex">
      <section className="ex-head">
        <h1>{t.mkNav}</h1>
        <SearchBox t={t} initial="" tipo={null} onGo={go} />
      </section>
      {catNav}
      {cards === null ? <p className="mono ex-state">{t.loading}</p> : failed ? <p className="mono ex-state">{t.dirLoadFail}</p> : items.length === 0 ? <p className="ex-state">{t.mkEmpty}</p> : (<>
        {featured.length > 0 && (
          <section className="ex-featured">
            <div className="ex-sechead"><h2>{t.exFeatured}</h2></div>
            <div className="ex-fstrip">
              {featured.map((it, i) => i === 0 ? (
                <a key={it.key} className="ex-fmain" href={it.href}>
                  <span className="ex-pic"><Pic src={it.img} alt={it.title} fallback={it.title} eager /></span>
                  <span className="ex-fcopy">
                    <h3>{it.title}</h3>
                    <span className="ex-fbottom"><span>{it.artist}</span><span><Price offer={it} lang={lang} />{it.medium ? ` · ${it.medium}` : ""}</span><span className="ex-fcta">{t.exCommission} <span aria-hidden>→</span></span></span>
                  </span>
                </a>
              ) : <div key={it.key} className="ex-fside"><Art it={it} lang={lang} /></div>)}
            </div>
          </section>
        )}
        <div className="ex-cats">
          {rows.map((r) => (
            <section className="ex-cat" key={r.id || "otros"}>
              <div className="ex-cat-side">
                <h2>{r.label}<span className="ex-count">{r.count}</span></h2>
                {link(r.id ? hrefFor({ tipo: r.id }) : hrefFor({ all: true }), true, "ex-arrow", <>{t.exSeeAll} <span aria-hidden>→</span></>, { "aria-label": `${t.exSeeAll}: ${r.label}` })}
              </div>
              <div className="ex-track" role="region" aria-label={r.label} tabIndex={0}>
                {r.items.map((it) => <Art key={it.key} it={it} lang={lang} />)}
              </div>
            </section>
          ))}
        </div>
        <section className="ex-allend"><h2>{t.exAllTitle}</h2>{link(hrefFor({ all: true }), true, "ex-arrow", <>{t.exSeeAll} <span aria-hidden>→</span></>)}</section>
      </>)}
    </div>
  );

  const shown = results.slice(0, limit);
  return (
    <div className="ex ex-list">
      <nav className="ex-crumbs" aria-label={t.exBack}>{link(EXPLORE, true, "", <>← {t.mkNav}</>)}</nav>
      <section className="ex-head ex-listhead">
        <h1>{title}</h1>
        <SearchBox t={t} initial={view.q} tipo={active} onGo={go} />
      </section>
      {catNav}
      {active && view.q && <p className="ex-scope">{link(hrefFor({ q: view.q }), true, "ex-arrow", t.exSearchAll)}</p>}
      <section className="ex-filters" aria-label={t.exFilters}>
        <div className="ex-field"><label htmlFor="ex-orden">{t.exSort}</label><select id="ex-orden" value={view.orden} onChange={(e) => setF("orden", e.target.value)}><option value="">{t.exSortFeatured}</option><option value="menor">{t.exSortLow}</option><option value="mayor">{t.exSortHigh}</option></select></div>
        <div className="ex-field"><label htmlFor="ex-precio">{t.exPrice}</label><select id="ex-precio" value={view.precio} onChange={(e) => setF("precio", e.target.value)}><option value="">{t.exPriceAny}</option><option value="0-25">{t.exPriceLow}</option><option value="26-40">{t.exPriceMid}</option><option value="41">{t.exPriceHigh}</option></select></div>
        <div className="ex-field"><label htmlFor="ex-tecnica">{t.exTechnique}</label><select id="ex-tecnica" value={view.tecnica} onChange={(e) => setF("tecnica", e.target.value)}><option value="">{t.exTechAny}</option><option value="manual">{t.exTechManual}</option><option value="digital">{t.exTechDigital}</option></select></div>
        <div className="ex-field"><label htmlFor="ex-artista">{t.exArtist}</label><select id="ex-artista" value={view.artista} onChange={(e) => setF("artista", e.target.value)}><option value="">{t.exArtistAny}</option>{artists.map(([slug, name]) => <option key={slug} value={slug}>{name}</option>)}</select></div>
      </section>
      <div className="ex-resultbar">
        <div className="ex-resultleft"><span aria-live="polite">{cards === null ? t.loading : t.exCount(results.length)}</span>{(hasFilters || view.q) && link(hrefFor({ tipo: active, all: !active }), false, "ex-textbtn", t.exClear)}</div>
        <div className="ex-viewtoggle" role="group" aria-label={t.exView}>
          <button type="button" aria-pressed={view.vista === "lista"} onClick={() => setF("vista", "lista")}>{t.exViewList}</button>
          <button type="button" aria-pressed={view.vista === "grilla"} onClick={() => setF("vista", "grilla")}>{t.exViewGrid}</button>
        </div>
      </div>
      {cards === null ? null : failed ? <p className="mono ex-state">{t.dirLoadFail}</p> : results.length === 0 ? (
        <div className="ex-empty"><p>{t.exNoResults}</p>{link(hrefFor({ all: true }), true, "ex-arrow", <>{t.exAllTitle} <span aria-hidden>→</span></>)}</div>
      ) : view.vista === "grilla" ? (
        <div className="ex-grid">{shown.map((it) => <Art key={it.key} it={it} lang={lang} />)}</div>
      ) : (
        <div className="ex-rows">
          {shown.map((it) => (
            <article className="ex-row" key={it.key}>
              <a className="ex-pic" href={it.href} aria-hidden tabIndex={-1} onClick={savePos}><Pic src={it.img} alt="" fallback={it.title} /></a>
              <div className="ex-row-details"><h2><a href={it.href} onClick={savePos}>{it.title}</a></h2>{it.medium && <p className="ex-row-sub">{it.medium}</p>}</div>
              <p className="ex-row-artist"><a href={it.profileHref}>{it.artist}</a></p>
              <p className="ex-row-tech">{techniqueOf(it) === "digital" ? t.exTechDigital : t.exTechManual}{it.royaltyPct > 0 && <small>{t.mkRoyalty(pct(it.royaltyPct, lang))}</small>}</p>
              <p className="ex-price"><Price offer={it} lang={lang} /></p>
              <a className="ex-go" href={it.href} aria-label={`${t.exCommission}: ${it.title}`} onClick={savePos}><span aria-hidden>→</span></a>
            </article>
          ))}
        </div>
      )}
      {results.length > limit && <div className="ex-more"><button type="button" className="btn" onClick={() => setLimit(limit + PAGE)}>{t.exMore}</button></div>}
    </div>
  );
}

function savePos() { try { sessionStorage.setItem("cename.exploreScroll", String(Math.round(scrollY))); sessionStorage.setItem("cename.exploreHref", location.pathname + location.search); } catch {} }

export function MarketStrip({ t, lang }: { t: T; lang: Lang }) {
  const { cards } = useCards();
  const items = useMemo(() => {
    const all = buildCatalog(cards || []);
    const feat = featuredOf(all).filter((i) => i.img);
    const hero = "/katho/conejos-rojos.webp";
    const rest = all.filter((i) => i.img && i.img !== hero && !feat.some((f) => f.key === i.key));
    return [...feat.filter((i) => i.img !== hero), ...rest].slice(0, 4);
  }, [cards]);
  if (items.length < 2) return null;
  return (
    <section className="ex home-section ex-strip">
      <div className="ex-sechead"><h2>{t.exHomeFeatured}</h2><a className="ex-arrow" href={EXPLORE}>{t.exSeeAllPlural} <span aria-hidden>→</span></a></div>
      <div className="ex-homegrid">{items.map((it) => <Art key={it.key} it={it} lang={lang} />)}</div>
    </section>
  );
}

export function CategoryIndex({ lang }: { lang: Lang }) {
  const { cards } = useCards();
  const cats = useMemo(() => categoriesOf(buildCatalog(cards || [])).slice(0, 4), [cards]);
  if (!cats.length) return null;
  return (
    <nav className="ex-catindex" aria-label={lang === "en" ? "Commission categories" : "Categorías de encargos"}>
      {cats.map((c) => <a key={c.id} href={`${EXPLORE}?tipo=${c.id}`}>{kindLabel(c.id, lang)}<span aria-hidden>→</span></a>)}
    </nav>
  );
}
