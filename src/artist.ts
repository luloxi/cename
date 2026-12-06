import { validateTerms, type ArtistTerms } from "./terms.ts";
import { MAX_DONATION_USDC, MAX_PRICE_USDC } from "./config.ts";
import { KIND_IDS, MAX_KINDS } from "./kinds.ts";
export { KINDS, KIND_IDS, MAX_KINDS, fold, kindsOf } from "./kinds.ts";
// Artist profiles. Katho's default profile lives here; every profile (hers included, once edited) is stored in KV.
export type CommissionType = {
  id: string; name: string; medium: string; blurb: string;
  priceUsdc: number; /** v1 only; v2 pays in 4 x 25% */ advancePct?: number; deliveryDays: number; royaltyPct: number; color: "sol" | "rosa" | "cielo";
  /** false = digital delivery only. Omitted: inferred from the medium (not "digital"). */
  physical?: boolean;
  /** Optional header image for the offer card (/media/…, /katho/… or https). */
  img?: string;
};
export type Artwork = { src: string; title: string; detail?: string; certified?: boolean };
export type Donation = { enabled: boolean; suggestedUsdc: number };
export type LinkItem = { label: string; url: string; handle: string };
/** Profile texts the artist writes in her own voice. Empty = first-person defaults from the UI language. */
export const COPY_KEYS = ["commissionTitle", "commissionSub", "commissionLede", "aboutTitle", "featuredTitle", "featuredLede", "donateTitle", "donateText"] as const;
export type CopyKey = (typeof COPY_KEYS)[number];
export type ProfileCopy = Partial<Record<CopyKey, string>>;
export type Artist = {
  slug: string; name: string; tagline: string; bio: string; place: string;
  address: string; // testnet payout address (G…), also the wallet that owns the profile
  googleEmail?: string; // optional Google account that may also edit the profile
  avatar: string;
  portfolio: { label: string; url: string; note: string } | null;
  links: LinkItem[];
  awards: string[];
  works: Artwork[];
  types: CommissionType[];
  donation: Donation;
  copy?: ProfileCopy;
  /** "collector": a collector's own page (bio, links, works they own), no commission section. Default "artist". */
  kind?: "artist" | "collector";
  /** Commission terms the artist shows before a collector signs. Omitted = suggested defaults. */
  terms?: ArtistTerms;
  /** Kinds of work the artist offers (ids from KINDS), shown as chips in the directory. Omitted = inferred from the offer types. */
  kinds?: string[];
};

export const KATHO_SLUG = "kathonejo";
export const KATHO: Artist = {
  slug: KATHO_SLUG,
  name: "Kathonejo",
  tagline: "Artista mágica · pintora y diseñadora",
  place: "La Boca, Buenos Aires",
  bio: "Pinto seres hechos de energías y elementos: están vivos y parecen conejos. Se nutren de la materialidad, el sol y la luna, las nubes y los símbolos que dan forma a pequeños universos. Trabajo con acrílico, acuarela, tinta y medios mixtos, y también en digital. Creer, crear, conectar.",
  address: "GBERSRTDSH3DKRFHKZ7JJ4UW6DPURJ7H4RTWY4URLABYMBGRIE2BYVQP",
  googleEmail: "kathonejo@gmail.com",
  avatar: "/katho/katho.webp",
  portfolio: { label: "Portfolio", url: "https://kathonejo.com", note: "obras, muestras y novedades" },
  links: [
    { label: "Instagram", handle: "@kathonejo", url: "https://www.instagram.com/kathonejo" },
    { label: "X", handle: "@kathonejo", url: "https://x.com/kathonejo" },
    { label: "Farcaster", handle: "kathonejo", url: "https://farcaster.xyz/kathonejo" },
    { label: "objkt", handle: "obras digitales", url: "https://objkt.com/users/tz1RJrNjLgJfuJvWEvBgzBXdbeCnL5SKxMyj" },
    { label: "Blog mágico", handle: "portrait.so", url: "https://portrait.so/kathonejo" },
    { label: "Obras disponibles 2026", handle: "originales y copias", url: "https://kathonejo-obras.vercel.app" },
  ],
  donation: { enabled: true, suggestedUsdc: 3 },
  // Katho's own voice, built from her bio and her pages (no new facts)
  copy: {
    commissionTitle: "Encargame una obra",
    commissionSub: "contame tu idea y la pinto para vos",
    commissionLede: "Elegí la técnica y contame qué imaginás: qué energía, qué elementos, qué pequeño universo. Me pagás por etapas y lo que todavía no se liberó es reembolsable.",
    aboutTitle: "Sobre mí",
    featuredTitle: "Mis obras",
    featuredLede: "Mis originales llevan certificado de autenticidad firmado por mí.",
    donateTitle: "Invitame un café",
    donateText: "Si te gusta lo que hago, podés mandarme una donación. Me llega directo, sin intermediarios.",
  },
  awards: [
    "1er lugar arte tradicional · B-Arte, LaBitconf 2025",
    "1er lugar · 155° aniversario de La Boca, 2025",
    "1er lugar NFT · LEO Art, Gamma.Stacks 2026",
  ],
  works: [
    { src: "/katho/proof-of-work.webp", title: "Proof of Work and Genesis", detail: "2025 · acrílico y medios mixtos · 50 × 40 cm", certified: true },
    { src: "/katho/dos-monedas.webp", title: "Dos monedas y conejos de agua infinitos", detail: "2026 · acrílico y medios mixtos · 55 × 37 cm", certified: true },
    { src: "/katho/la-boca-de-noche.webp", title: "La Boca de Noche", detail: "2025 · acrílico y medios mixtos · 50 × 40 cm", certified: true },
    { src: "/katho/conejitos-piedra-espada.webp", title: "Conejitos de piedra y espada", detail: "2026 · pintura fluorescente sobre lienzo · 60 × 50 cm", certified: true },
    { src: "/katho/conejos-dorados.webp", title: "Conejos dorados bajo la luna", detail: "2024 · medios mixtos con tinta dorada · 50 × 40 cm", certified: true },
    { src: "/katho/trebol-conejos.webp", title: "Trébol × conejos" },
    { src: "/katho/conejo-mago.webp", title: "Conejo mago" },
    { src: "/katho/conejos-rojos.webp", title: "Conejos de fuego" },
    { src: "/katho/manos-sol.webp", title: "Manos y sol" },
    { src: "/katho/conejos-amarillos.webp", title: "Conejos amarillos" },
    { src: "/katho/rosa.webp", title: "Rosa" },
    { src: "/katho/manos-conejo.webp", title: "Manos y conejo" },
  ],
  types: [
    { id: "boceto", name: "Boceto mágico", medium: "tinta sobre papel", blurb: "Un conejito rápido, a mano, con la energía del momento.", priceUsdc: 5, deliveryDays: 5, royaltyPct: 5, color: "cielo", physical: true, img: "/media/katho/types/boceto.webp" },
    { id: "digital", name: "Conejito digital", medium: "ilustración digital", blurb: "Tu idea convertida en un ser mágico, lista para pantalla o impresión.", priceUsdc: 12, deliveryDays: 10, royaltyPct: 10, color: "rosa", physical: false, img: "/media/katho/types/digital.webp" },
    { id: "retrato", name: "Retrato en conejo", medium: "acuarela y lápices", blurb: "Vos, alguien que quieras o tu mascota, en versión conejo.", priceUsdc: 20, deliveryDays: 14, royaltyPct: 10, color: "sol", physical: true, img: "/media/katho/types/retrato.webp" },
    { id: "lienzo", name: "Pintura en lienzo", medium: "acrílico y medios mixtos", blurb: "Una pieza única, con símbolos y colores pensados para vos.", priceUsdc: 40, deliveryDays: 30, royaltyPct: 15, color: "cielo", physical: true, img: "/media/katho/types/lienzo.webp" },
  ],
};

export const RESERVED = new Set(["crear", "create", "api", "media", "katho", "admin", "cename", "login", "editar", "new", "artistas", "artists"]);
export const SLUG_RE = /^[a-z0-9_]{3,24}$/;

const isUrl = (u: unknown) => typeof u === "string" && u.length <= 500 && /^(https:\/\/|http:\/\/|\/media\/|\/katho\/)/.test(u);
const str = (v: unknown, max: number) => typeof v === "string" && v.length <= max;

/** Limits shared by the editor (maxLength, hints, client check) and the Worker. One source of truth. */
export const LIMITS = {
  name: 60, tagline: 120, place: 80, bio: 1200, url: 500, award: 120, awards: 8,
  linkLabel: 40, linkHandle: 60, links: 12, workTitle: 80, workDetail: 120, works: 16,
  portfolioNote: 120, types: 6, typeName: 60, typeMedium: 60, typeBlurb: 200,
  /** Price ceilings: testnet only (what one faucet load can pay); null = none, as on mainnet. See config.ts. */
  priceMax: MAX_PRICE_USDC as number | null, daysMax: 365, royaltyMax: 50, donationMax: MAX_DONATION_USDC as number | null,
  copyShort: 120, copyLong: 400, email: 120, imageBytes: 3 * 1024 * 1024,
} as const;
export const IMAGE_TYPES = /^image\/(webp|png|jpeg|gif)$/;

/** Which field is wrong and why, so the editor can say it in words and focus the field. `path` is e.g. "types.2.priceUsdc". */
export type Problem = { path: string; rule: "required" | "max" | "range" | "url" | "format" | "count"; limit?: number };
const P = (path: string, rule: Problem["rule"], limit?: number): Problem => ({ path, rule, ...(limit === undefined ? {} : { limit }) });
const len = (v: unknown, max: number, path: string, required = false): Problem | null =>
  typeof v !== "string" ? P(path, "format") : required && !v.trim() ? P(path, "required") : v.length > max ? P(path, "max", max) : null;
const first = (...ps: (Problem | null)[]) => ps.find(Boolean) || null;

/** Shared validation (the editor runs it before sending; the Worker runs it before saving). Returns the first problem or null. */
export function checkProfile(p: any, caps: { priceMax: number | null; donationMax: number | null } = LIMITS): Problem | null {
  if (!p || typeof p !== "object") return P("profile", "format");
  if (!SLUG_RE.test(p.slug || "")) return P("slug", "format");
  let r = first(len(p.name, LIMITS.name, "name", true), len(p.tagline, LIMITS.tagline, "tagline"), len(p.place, LIMITS.place, "place"), len(p.bio, LIMITS.bio, "bio"));
  if (r) return r;
  if (p.avatar && !isUrl(p.avatar)) return P("avatar", "url");
  if (p.portfolio) {
    if (!isUrl(p.portfolio.url)) return P("portfolio.url", "url");
    if (!str(p.portfolio.note, LIMITS.portfolioNote)) return P("portfolio.note", "max", LIMITS.portfolioNote);
  }
  if (!Array.isArray(p.links)) return P("links", "format");
  if (p.links.length > LIMITS.links) return P("links", "count", LIMITS.links);
  for (let i = 0; i < p.links.length; i++) {
    const l = p.links[i] || {};
    r = first(len(l.label, LIMITS.linkLabel, `links.${i}.label`), len(l.handle, LIMITS.linkHandle, `links.${i}.handle`), isUrl(l.url) ? null : P(`links.${i}.url`, "url"));
    if (r) return r;
  }
  if (!Array.isArray(p.awards)) return P("awards", "format");
  if (p.awards.length > LIMITS.awards) return P("awards", "count", LIMITS.awards);
  for (let i = 0; i < p.awards.length; i++) if ((r = len(p.awards[i], LIMITS.award, `awards.${i}`))) return r;
  if (!Array.isArray(p.works)) return P("works", "format");
  if (p.works.length > LIMITS.works) return P("works", "count", LIMITS.works);
  for (let i = 0; i < p.works.length; i++) {
    const w = p.works[i] || {};
    r = first(isUrl(w.src) ? null : P(`works.${i}.src`, "url"), len(w.title, LIMITS.workTitle, `works.${i}.title`), w.detail === undefined ? null : len(w.detail, LIMITS.workDetail, `works.${i}.detail`));
    if (r) return r;
  }
  if (p.kind !== undefined && p.kind !== "artist" && p.kind !== "collector") return P("kind", "format");
  if (p.kinds !== undefined) {
    if (!Array.isArray(p.kinds) || p.kinds.some((k: unknown) => typeof k !== "string" || !KIND_IDS.includes(k)) || new Set(p.kinds).size !== p.kinds.length) return P("kinds", "format");
    if (p.kinds.length > MAX_KINDS) return P("kinds", "count", MAX_KINDS);
  }
  if (!Array.isArray(p.types)) return P("types", "format");
  if (p.kind !== "collector" && p.types.length < 1) return P("types", "required");
  if (p.types.length > LIMITS.types) return P("types", "count", LIMITS.types);
  for (let i = 0; i < p.types.length; i++) {
    const t = p.types[i] || {}, k = `types.${i}.`;
    if (!str(t.id, 24)) return P(k + "id", "format");
    if ((r = first(len(t.name, LIMITS.typeName, k + "name", true), len(t.medium, LIMITS.typeMedium, k + "medium"), len(t.blurb, LIMITS.typeBlurb, k + "blurb")))) return r;
    if (!(Number.isFinite(t.priceUsdc) && t.priceUsdc > 0 && (caps.priceMax === null || t.priceUsdc <= caps.priceMax))) return P(k + "priceUsdc", "range", caps.priceMax ?? undefined);
    if (!(Number.isInteger(t.deliveryDays) && t.deliveryDays >= 1 && t.deliveryDays <= LIMITS.daysMax)) return P(k + "deliveryDays", "range", LIMITS.daysMax);
    if (!(t.royaltyPct >= 0 && t.royaltyPct <= LIMITS.royaltyMax)) return P(k + "royaltyPct", "range", LIMITS.royaltyMax);
    if (!["sol", "rosa", "cielo"].includes(t.color)) return P(k + "color", "format");
    if (t.physical !== undefined && typeof t.physical !== "boolean") return P(k + "physical", "format");
    if (t.img !== undefined && !isUrl(t.img)) return P(k + "img", "url");
  }
  if (!p.donation || typeof p.donation.enabled !== "boolean") return P("donation", "format");
  if (!(Number.isFinite(p.donation.suggestedUsdc) && p.donation.suggestedUsdc > 0 && (caps.donationMax === null || p.donation.suggestedUsdc <= caps.donationMax))) return P("donation.suggestedUsdc", "range", caps.donationMax ?? undefined);
  if (p.copy !== undefined) {
    if (typeof p.copy !== "object" || p.copy === null) return P("copy", "format");
    for (const [k, v] of Object.entries(p.copy)) {
      if (!(COPY_KEYS as readonly string[]).includes(k)) return P(`copy.${k}`, "format");
      if (!str(v, k === "commissionLede" || k === "donateText" ? LIMITS.copyLong : LIMITS.copyShort)) return P(`copy.${k}`, "max", k === "commissionLede" || k === "donateText" ? LIMITS.copyLong : LIMITS.copyShort);
    }
  }
  if (p.googleEmail !== undefined && p.googleEmail !== "" && !(str(p.googleEmail, LIMITS.email) && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(p.googleEmail))) return P("googleEmail", "format");
  if (p.terms !== undefined) {
    const e = validateTerms(p.terms);
    if (e) return P("terms.custom", p.terms?.mode === "custom" && !(p.terms.custom || "").trim() ? "required" : "max", 4000);
  }
  return null;
}

/** Coarse error key, kept for the Worker's `invalid_<key>` responses. */
export function validateProfile(p: any): string | null {
  const pr = checkProfile(p);
  if (!pr) return null;
  const root = pr.path.split(".")[0];
  return ["slug", "name", "avatar", "portfolio", "links", "works", "types", "donation", "terms", "kinds"].includes(root) ? root
    : root === "googleEmail" ? "email" : root === "profile" || root === "kind" ? "bad" : "text";
}

/** A physical original (paper, canvas, etc.), as opposed to a digital file. */
export const isPhysical = (t: { id?: string; medium?: string; title?: string; physical?: boolean }) =>
  t.physical !== undefined ? !!t.physical : !/digital/i.test(`${t.id || ""} ${t.medium || ""} ${t.title || ""}`);
