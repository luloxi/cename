import { useEffect, useMemo, useState } from "react";
import * as API from "./api";
import { coverOf, kindLabel, orderCards, priceFrom, type DirCard } from "./directory";
import { buildCatalog, categoriesOf, filterItems, type MarketItem } from "./market";
import type { Lang, T } from "./i18n";

const fmtPrice = (n: number, lang: Lang) => (lang === "en" ? `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}` : `US$ ${n.toLocaleString("es-AR", { maximumFractionDigits: 2 })}`);
const pct = (n: number, lang: Lang) => `${n.toLocaleString(lang === "en" ? "en-US" : "es-AR", { maximumFractionDigits: 2 })}%`;

function useCards() {
  const [cards, setCards] = useState<DirCard[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { API.directory().then(setCards).catch(() => { setFailed(true); setCards([]); }); }, []);
  return { cards, failed };
}

function Pic({ src, alt, fallback }: { src: string; alt: string; fallback: string }) {
  const [bad, setBad] = useState(false);
  useEffect(() => setBad(false), [src]);
  return src && !bad ? <img src={src} alt={alt} loading="lazy" decoding="async" onError={() => setBad(true)} /> : <span className="mk-none" aria-hidden>{fallback.charAt(0)}</span>;
}

function Item({ it, t, lang }: { it: MarketItem; t: T; lang: Lang }) {
  return (
    <article className="mk-item">
      <a className="mk-img" href={it.href} aria-label={`${it.title}, ${it.artist}`} tabIndex={-1}>
        <Pic src={it.img} alt={it.title} fallback={it.title} />
      </a>
      <h3 className="mk-title"><a href={it.href}>{it.title}</a></h3>
      <p className="mk-by"><a href={it.profileHref}>{it.artist}</a></p>
      {it.medium && <p className="mk-medium">{it.medium}</p>}
      <p className="mk-price"><span>{fmtPrice(it.priceUsdc, lang)}</span>{it.royaltyPct > 0 && <span className="mk-roy">{t.mkRoyalty(pct(it.royaltyPct, lang))}</span>}</p>
      <a className="mk-cta" href={it.href}>{t.mkCommission}</a>
    </article>
  );
}

function ArtistTile({ c, t, lang }: { c: DirCard; t: T; lang: Lang }) {
  const cover = coverOf(c), from = priceFrom(c);
  return (
    <a className="mk-artist" href={`/@${c.slug}`}>
      <Pic src={cover} alt="" fallback={c.name} />
      <span className="mk-artist-name">{c.name}</span>
      <span className="mk-medium">{[c.tagline, c.place].filter(Boolean).join(" · ")}</span>
      {c.kinds.length > 0 && <span className="mk-medium">{c.kinds.map((k) => kindLabel(k, lang)).join(", ")}</span>}
      {from !== null && <span className="mk-price"><span>{t.dirFrom(fmtPrice(from, lang))}</span></span>}
    </a>
  );
}

export function Market({ t, lang }: { t: T; lang: Lang }) {
  const { cards, failed } = useCards();
  const init = new URLSearchParams(location.search);
  const [view, setView] = useState<"obras" | "artistas">(init.get("ver") === "artistas" || init.get("view") === "artists" ? "artistas" : "obras");
  const [kind, setKind] = useState<string | null>(init.get("tipo"));
  useEffect(() => { document.title = lang === "en" ? "Marketplace · CENAME" : "Mercado · CENAME"; window.scrollTo({ top: 0, left: 0, behavior: "instant" }); }, [lang]);
  useEffect(() => {
    const u = new URL(location.href);
    u.searchParams.delete("ver"); u.searchParams.delete("view");
    if (view === "artistas") u.searchParams.set(lang === "en" ? "view" : "ver", lang === "en" ? "artists" : "artistas");
    kind && view === "obras" ? u.searchParams.set("tipo", kind) : u.searchParams.delete("tipo");
    history.replaceState(null, "", u.pathname + u.search + u.hash);
  }, [view, kind, lang]);
  const items = useMemo(() => buildCatalog(cards || []), [cards]);
  const cats = useMemo(() => categoriesOf(items), [items]);
  const active = kind && cats.some((c) => c.id === kind) ? kind : null;
  const shown = useMemo(() => filterItems(items, active), [items, active]);
  const artists = useMemo(() => (cards ? orderCards(cards, "mercado") : []), [cards]);
  return (
    <>
      <section className="mk-head">
        <p className="label">{t.mkKicker}</p>
        <h1 className="mk-h1">{t.mkTitle}</h1>
        <p className="mk-note">{t.mkRoyaltiesNote} <a href="/terminos#regalias">{t.royaltyMore}</a></p>
        <div className="mk-tabs" role="tablist" aria-label={t.mkKicker}>
          <button type="button" role="tab" aria-selected={view === "obras"} className={view === "obras" ? "on" : ""} onClick={() => setView("obras")}>{t.mkTabWorks}</button>
          <button type="button" role="tab" aria-selected={view === "artistas"} className={view === "artistas" ? "on" : ""} onClick={() => setView("artistas")}>{t.dirNav}</button>
        </div>
        {view === "obras" && cats.length > 0 && (
          <div className="mk-cats" role="group" aria-label={t.dirKindsLabel}>
            <button type="button" aria-pressed={!active} onClick={() => setKind(null)}>{t.dirAll}</button>
            {cats.map((k) => <button key={k.id} type="button" aria-pressed={active === k.id} onClick={() => setKind(active === k.id ? null : k.id)}>{kindLabel(k.id, lang)}</button>)}
          </div>
        )}
      </section>
      <section className="mk-body" aria-live="polite">
        {cards === null ? <p className="mono">{t.loading}</p>
          : failed ? <p className="mono">{t.dirLoadFail}</p>
          : view === "artistas" ? (
            artists.length ? <div className="mk-grid mk-artists">{artists.map((c) => <ArtistTile key={c.slug} c={c} t={t} lang={lang} />)}</div> : <p>{t.dirEmptyH}</p>
          ) : items.length === 0 ? <p>{t.mkEmpty}</p>
          : shown.length ? <div className="mk-grid">{shown.map((it) => <Item key={it.key} it={it} t={t} lang={lang} />)}</div>
          : <p>{t.mkNoMatch} <button type="button" className="mk-linkbtn" onClick={() => setKind(null)}>{t.dirClear}</button></p>}
      </section>
    </>
  );
}

export function MarketStrip({ t, lang }: { t: T; lang: Lang }) {
  const { cards } = useCards();
  const items = useMemo(() => buildCatalog(cards || []).filter((i) => i.img).slice(0, 4), [cards]);
  if (items.length < 2) return null;
  return (
    <section className="land-band mk-strip">
      <div className="mk-strip-head"><p className="label">{t.mkKicker}</p><a href={lang === "en" ? "/marketplace" : "/mercado"}>{t.mkSeeAll}</a></div>
      <div className="mk-grid">{items.map((it) => <Item key={it.key} it={it} t={t} lang={lang} />)}</div>
    </section>
  );
}
