import { KINDS, KIND_IDS, fold, kindsOf } from "./kinds.ts";
import { priceFields, type PriceFields } from "./currency.ts";

export const MAX_ROYALTY_BPS = 5000;

export type MarketType = PriceFields & { id: string; name: string; medium?: string; priceUsdc: number; color?: string; img?: string; royaltyPct?: number };
export type MarketCard = {
  slug: string; name: string; avatar: string; tagline?: string; place?: string;
  works: { src: string; title: string }[];
  types: MarketType[];
  kinds: string[];
};

export type MarketItem = PriceFields & {
  key: string; slug: string; artist: string; avatar: string;
  typeId: string; title: string; medium: string; priceUsdc: number;
  royaltyPct: number; royaltyBps: number;
  img: string; kinds: string[]; href: string; profileHref: string;
};

export const cleanTitle = (s: string) => (s || "").replace(/\s+/g, " ").trim();

export function royaltyOf(pct: unknown): { royaltyPct: number; royaltyBps: number } {
  const n = typeof pct === "number" && Number.isFinite(pct) ? pct : 0;
  const royaltyPct = Math.min(Math.max(n, 0), MAX_ROYALTY_BPS / 100);
  return { royaltyPct, royaltyBps: Math.round(royaltyPct * 100) };
}

export function itemKinds(ty: MarketType, artistKinds: string[]): string[] {
  const own = kindsOf({ types: [{ name: ty.name, medium: ty.medium }] });
  if (own.length) return own;
  return (artistKinds || []).filter((k) => KIND_IDS.includes(k)).slice(0, 1);
}

export function buildCatalog(cards: MarketCard[]): MarketItem[] {
  const lists = cards
    .filter((c) => c.slug && c.types?.length)
    .slice()
    .sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .map((c) => {
      const seen = new Set<string>();
      return c.types.filter((ty) => ty.id && !seen.has(ty.id) && seen.add(ty.id) && Number.isFinite(ty.priceUsdc) && ty.priceUsdc > 0).map((ty): MarketItem => ({
        key: `${c.slug}/${ty.id}`, slug: c.slug, artist: cleanTitle(c.name) || c.slug, avatar: c.avatar || "",
        typeId: ty.id, title: cleanTitle(ty.name) || cleanTitle(ty.medium || ""), medium: cleanTitle(ty.medium || ""),
        priceUsdc: ty.priceUsdc, ...priceFields(ty), ...royaltyOf(ty.royaltyPct),
        img: ty.img || c.works?.[0]?.src || "",
        kinds: itemKinds(ty, c.kinds || []),
        href: `/@${c.slug}#/encargar/${encodeURIComponent(ty.id)}`,
        profileHref: `/@${c.slug}`,
      }));
    });
  const out: MarketItem[] = [];
  for (let i = 0; lists.some((l) => i < l.length); i++) for (const l of lists) if (i < l.length) out.push(l[i]);
  return out;
}

export function categoriesOf(items: MarketItem[]): { id: string; count: number }[] {
  const n = new Map<string, number>();
  for (const it of items) for (const k of it.kinds) n.set(k, (n.get(k) || 0) + 1);
  return KINDS.filter((k) => n.has(k.id)).map((k, i) => ({ id: k.id, count: n.get(k.id)!, i }))
    .sort((a, b) => b.count - a.count || a.i - b.i).map(({ id, count }) => ({ id, count }));
}

export function filterItems(items: MarketItem[], kind: string | null, query = ""): MarketItem[] {
  const words = fold(query).split(/[^a-z0-9]+/).filter(Boolean);
  return items.filter((it) => (!kind || it.kinds.includes(kind)) && (!words.length || words.every((w) => fold(`${it.title} ${it.medium} ${it.artist}`).includes(w))));
}

export function royaltySplit(salePrice: number, royaltyBps: number): { artist: number; seller: number } {
  const bps = Math.min(Math.max(Math.round(royaltyBps) || 0, 0), MAX_ROYALTY_BPS);
  const artist = Math.round(salePrice * bps) / 10000;
  return { artist, seller: Math.round((salePrice - artist) * 100) / 100 };
}

export type Technique = "manual" | "digital";
export function techniqueOf(it: MarketItem): Technique {
  if (/digital/.test(fold(it.medium))) return "digital";
  if (/mano|acril|acuarel|oleo|lienzo|lapiz|tinta|pastel/.test(fold(it.medium))) return "manual";
  return it.kinds.includes("digital") && !it.kinds.some((k) => ["pintura", "escultura", "mural", "ceramica"].includes(k)) ? "digital" : "manual";
}

export const FEATURED_KEYS = ["kathonejo/boceto", "kathonejo/retrato", "kathonejo/t87204"];
export function featuredOf(items: MarketItem[], n = 3): MarketItem[] {
  const out: MarketItem[] = [];
  for (const k of FEATURED_KEYS) { const it = items.find((i) => i.key === k); if (it && !out.includes(it)) out.push(it); }
  const pool = items.filter((i) => i.img && !out.includes(i));
  let last = out[out.length - 1]?.slug;
  while (out.length < n && pool.length) {
    const idx = pool.findIndex((i) => i.slug !== last);
    const [pick] = pool.splice(idx >= 0 ? idx : 0, 1);
    out.push(pick); last = pick.slug;
  }
  return out.slice(0, n);
}

export type ListFilters = { kind: string | null; query?: string; orden?: string; precio?: string; tecnica?: string; artista?: string; lang?: "es" | "en" };
const kindNames = (it: MarketItem) => it.kinds.map((k) => { const x = KINDS.find((y) => y.id === k); return x ? x.es + " " + x.en : k; }).join(" ");
export function applyFilters(items: MarketItem[], f: ListFilters): MarketItem[] {
  const words = fold(f.query || "").split(/[^a-z0-9]+/).filter(Boolean);
  let out = items.filter((it) => (!f.kind || it.kinds.includes(f.kind))
    && (!words.length || words.every((w) => fold(it.title + " " + it.medium + " " + it.artist + " " + kindNames(it)).includes(w)))
    && (!f.tecnica || techniqueOf(it) === f.tecnica)
    && (!f.artista || it.slug === f.artista)
    && (f.precio === "0-25" ? it.priceUsdc <= 25 : f.precio === "26-40" ? it.priceUsdc > 25 && it.priceUsdc <= 40 : f.precio === "41" ? it.priceUsdc > 40 : true));
  if (f.orden === "menor") out = out.slice().sort((a, b) => a.priceUsdc - b.priceUsdc);
  else if (f.orden === "mayor") out = out.slice().sort((a, b) => b.priceUsdc - a.priceUsdc);
  else { const feat = featuredOf(items); out = out.slice().sort((a, b) => { const ia = feat.indexOf(a), ib = feat.indexOf(b); return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib); }); }
  return out;
}
