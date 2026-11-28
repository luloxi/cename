// Artist profile. Defaults live here; the artist can publish changes from «modo artista» (stored in KV, signed).
export type CommissionType = {
  id: string; name: string; medium: string; blurb: string;
  priceUsdc: number; advancePct: number; deliveryMinutes: number; royaltyPct: number; color: "sol" | "rosa" | "cielo";
};
export type Artwork = { src: string; title: string; detail?: string };
export type Artist = {
  slug: string; name: string; fullName: string; tagline: string; bio: string; place: string;
  address: string; // testnet payout address (G…)
  avatar: string; logo: string;
  links: { label: string; url: string }[];
  awards: string[];
  works: Artwork[];
  types: CommissionType[];
};

export const KATHO: Artist = {
  slug: "katho",
  name: "Kathonejo",
  fullName: "Katherine Sánchez Carrasco",
  tagline: "Artista mágica · pintora y diseñadora",
  place: "La Boca, Buenos Aires",
  bio: "Pinto seres hechos de energías y elementos: están vivos y parecen conejos. Se nutren de la materialidad, el sol y la luna, las nubes y los símbolos que dan forma a pequeños universos. Trabajo con acrílico, acuarela, tinta y medios mixtos, y también en digital. Creer, crear, conectar.",
  address: "GBERSRTDSH3DKRFHKZ7JJ4UW6DPURJ7H4RTWY4URLABYMBGRIE2BYVQP",
  avatar: "/katho/katho.webp",
  logo: "/katho/logo.webp",
  links: [
    { label: "Instagram", url: "https://www.instagram.com/kathonejo" },
    { label: "X", url: "https://x.com/kathonejo" },
    { label: "Farcaster", url: "https://farcaster.xyz/kathonejo" },
    { label: "objkt", url: "https://objkt.com/users/tz1RJrNjLgJfuJvWEvBgzBXdbeCnL5SKxMyj" },
    { label: "Blog", url: "https://portrait.so/kathonejo" },
    { label: "Linktree", url: "https://linktr.ee/kathonejo" },
  ],
  awards: [
    "1er lugar arte tradicional · B-Arte, LaBitconf 2025",
    "1er lugar · 155° aniversario de La Boca, 2025",
    "1er lugar NFT · LEO Art, Gamma.Stacks 2026",
  ],
  works: [
    { src: "/katho/proof-of-work.webp", title: "Proof of Work and Genesis", detail: "2025 · acrílico y medios mixtos · 50 × 40 cm" },
    { src: "/katho/dos-monedas.webp", title: "Dos monedas y conejos de agua infinitos", detail: "2026 · acrílico y medios mixtos · 55 × 37 cm" },
    { src: "/katho/la-boca-de-noche.webp", title: "La Boca de Noche", detail: "2025 · acrílico y medios mixtos · 50 × 40 cm" },
    { src: "/katho/conejitos-piedra-espada.webp", title: "Conejitos de piedra y espada", detail: "2026 · pintura fluorescente sobre lienzo · 60 × 50 cm" },
    { src: "/katho/conejos-dorados.webp", title: "Conejos dorados bajo la luna", detail: "2024 · medios mixtos con tinta dorada · 50 × 40 cm" },
    { src: "/katho/trebol-conejos.webp", title: "Trébol × conejos" },
    { src: "/katho/conejo-mago.webp", title: "Conejo mago" },
    { src: "/katho/conejos-rojos.webp", title: "Conejos de fuego" },
    { src: "/katho/manos-sol.webp", title: "Manos y sol" },
    { src: "/katho/conejos-amarillos.webp", title: "Conejos amarillos" },
    { src: "/katho/rosa.webp", title: "Rosa" },
    { src: "/katho/manos-conejo.webp", title: "Manos y conejo" },
  ],
  types: [
    { id: "boceto", name: "Boceto mágico", medium: "tinta sobre papel", blurb: "Un conejito rápido, a mano, con la energía del momento.", priceUsdc: 2, advancePct: 50, deliveryMinutes: 2, royaltyPct: 5, color: "cielo" },
    { id: "digital", name: "Conejito digital", medium: "ilustración digital", blurb: "Tu idea convertida en un ser mágico, lista para pantalla o impresión.", priceUsdc: 5, advancePct: 30, deliveryMinutes: 10, royaltyPct: 10, color: "rosa" },
    { id: "retrato", name: "Retrato en conejo", medium: "acuarela y lápices", blurb: "Vos, alguien que quieras o tu mascota, en versión conejo.", priceUsdc: 8, advancePct: 40, deliveryMinutes: 15, royaltyPct: 10, color: "sol" },
    { id: "lienzo", name: "Pintura en lienzo", medium: "acrílico y medios mixtos", blurb: "Una pieza única, con símbolos y colores pensados para vos.", priceUsdc: 15, advancePct: 50, deliveryMinutes: 30, royaltyPct: 15, color: "cielo" },
  ],
};

export const artistMessage = (a: Artist, ts: number) => `CENAME perfil ${a.slug} ${ts}\n${JSON.stringify({ types: a.types, bio: a.bio, address: a.address })}`;
