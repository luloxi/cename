import { KINDS, fold } from "./kinds.ts";
import type { PriceFields } from "./currency.ts";

export type DirCard = {
  slug: string; name: string; avatar: string; tagline: string; place: string;
  works: { src: string; title: string }[];
  types: (PriceFields & { id: string; name: string; medium?: string; priceUsdc: number; color: string; img?: string; royaltyPct?: number })[];
  kinds: string[];
};

const KIND_BY_ID = new Map<string, (typeof KINDS)[number]>(KINDS.map((k) => [k.id, k]));
export const kindLabel = (id: string, lang: "es" | "en") => KIND_BY_ID.get(id)?.[lang] ?? id;

export function kindsInUse(cards: DirCard[]): { id: string; count: number }[] {
  const n = new Map<string, number>();
  for (const c of cards) for (const k of c.kinds) n.set(k, (n.get(k) || 0) + 1);
  return KINDS.filter((k) => n.has(k.id)).map((k, i) => ({ id: k.id, count: n.get(k.id)!, i })).sort((a, b) => b.count - a.count || a.i - b.i).map(({ id, count }) => ({ id, count }));
}

function haystack(c: DirCard): string {
  const kinds = c.kinds.map((k) => `${KIND_BY_ID.get(k)?.es || ""} ${KIND_BY_ID.get(k)?.en || ""}`).join(" ");
  const types = c.types.map((t) => `${t.name} ${t.medium || ""}`).join(" ");
  return fold([c.name, c.slug, c.tagline, c.place, kinds, types].join(" "));
}

export function filterCards(cards: DirCard[], query: string, kind: string | null): DirCard[] {
  const words = fold(query).split(/[^a-z0-9]+/).filter(Boolean);
  return cards.filter((c) => (!kind || c.kinds.includes(kind)) && (!words.length || words.every((w) => haystack(c).includes(w))));
}

function rng(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}
function shuffle<T>(xs: T[], seed: string): T[] {
  const r = rng(seed), a = xs.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export function orderCards(cards: DirCard[], seed: string): DirCard[] {
  const sorted = cards.slice().sort((a, b) => (a.slug < b.slug ? -1 : 1));
  return [...shuffle(sorted.filter((c) => c.works.length > 0), seed), ...shuffle(sorted.filter((c) => !c.works.length), seed)];
}

export const coverOf = (c: DirCard): string => c.works[0]?.src || c.types.find((t) => t.img)?.img || "";
export const priceFrom = (c: DirCard): number | null => (c.types.length ? Math.min(...c.types.map((t) => t.priceUsdc)) : null);
