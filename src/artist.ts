import { validateTerms, type ArtistTerms } from "./terms";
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

export const RESERVED = new Set(["crear", "create", "api", "media", "katho", "admin", "cename", "login", "editar", "new"]);
export const SLUG_RE = /^[a-z0-9_]{3,24}$/;

const isUrl = (u: unknown) => typeof u === "string" && u.length <= 500 && /^(https:\/\/|http:\/\/|\/media\/|\/katho\/)/.test(u);
const str = (v: unknown, max: number) => typeof v === "string" && v.length <= max;

/** Shared validation (Worker uses it before saving). Returns an error key or null. */
export function validateProfile(p: any): string | null {
  if (!p || typeof p !== "object") return "bad";
  if (!SLUG_RE.test(p.slug || "")) return "slug";
  if (!str(p.name, 60) || !p.name.trim()) return "name";
  if (!str(p.tagline, 120) || !str(p.place, 80) || !str(p.bio, 1200)) return "text";
  if (p.avatar && !isUrl(p.avatar)) return "avatar";
  if (p.portfolio && (!isUrl(p.portfolio.url) || !str(p.portfolio.note, 120))) return "portfolio";
  if (!Array.isArray(p.links) || p.links.length > 12 || !p.links.every((l: any) => str(l.label, 40) && str(l.handle, 60) && isUrl(l.url))) return "links";
  if (!Array.isArray(p.awards) || p.awards.length > 8 || !p.awards.every((a: any) => str(a, 120))) return "text";
  if (!Array.isArray(p.works) || p.works.length > 16 || !p.works.every((w: any) => isUrl(w.src) && str(w.title, 80) && (w.detail === undefined || str(w.detail, 120)))) return "works";
  if (p.kind !== undefined && p.kind !== "artist" && p.kind !== "collector") return "bad";
  if (!Array.isArray(p.types) || (p.kind !== "collector" && p.types.length < 1) || p.types.length > 6) return "types";
  const okType = (t: any) => str(t.id, 24) && str(t.name, 60) && t.name.trim() && str(t.medium, 60) && str(t.blurb, 200)
    && t.priceUsdc > 0 && t.priceUsdc <= 50
    && Number.isInteger(t.deliveryDays) && t.deliveryDays >= 1 && t.deliveryDays <= 365 && t.royaltyPct >= 0 && t.royaltyPct <= 50
    && ["sol", "rosa", "cielo"].includes(t.color) && (t.physical === undefined || typeof t.physical === "boolean")
    && (t.img === undefined || isUrl(t.img));
  if (!p.types.every(okType)) return "types";
  if (!p.donation || typeof p.donation.enabled !== "boolean" || !(p.donation.suggestedUsdc > 0 && p.donation.suggestedUsdc <= 50)) return "donation";
  if (p.copy !== undefined && (typeof p.copy !== "object" || p.copy === null || Object.entries(p.copy).some(([k, v]) => !(COPY_KEYS as readonly string[]).includes(k) || !str(v, k === "commissionLede" || k === "donateText" ? 400 : 120)))) return "text";
  if (p.googleEmail !== undefined && p.googleEmail !== "" && !(str(p.googleEmail, 120) && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(p.googleEmail))) return "email";
  if (p.terms !== undefined && validateTerms(p.terms)) return "terms";
  return null;
}

/** A physical original (paper, canvas, etc.), as opposed to a digital file. */
export const isPhysical = (t: { id?: string; medium?: string; title?: string; physical?: boolean }) =>
  t.physical !== undefined ? !!t.physical : !/digital/i.test(`${t.id || ""} ${t.medium || ""} ${t.title || ""}`);
