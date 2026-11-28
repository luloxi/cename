// Sample past commissions for Katho's profile (uncertified works). Internal `sample: true` so they can be removed later; no visible mark.
export type Review = {
  id: string;
  sample?: boolean;
  name: string;
  type: string;
  typeEn: string;
  img: string;
  date: string; // YYYY-MM-DD
  stars: number;
  text: string;
  textEn: string;
  commissionId?: number;
};

export const KATHO_EXAMPLES: Review[] = [
  {
    id: "ex:1", sample: true, name: "Marina",
    type: "Conejito digital", typeEn: "Digital bunny",
    img: "/katho/trebol-conejos.webp", date: "2026-08-14", stars: 5,
    text: "Le conté una idea suelta y me devolvió un universo. Lo tengo de fondo en el taller.",
    textEn: "I gave her a loose idea and she sent back a whole little universe. It's the wallpaper in my studio.",
  },
  {
    id: "ex:2", sample: true, name: "Tomás",
    type: "Retrato en acuarela", typeEn: "Watercolor portrait",
    img: "/katho/conejo-mago.webp", date: "2026-06-03", stars: 5,
    text: "El boceto ya tenía el gesto. La entrega llegó en fecha y el color es justo el que imaginaba.",
    textEn: "The sketch already had the gesture. It arrived on time and the color is exactly what I had in mind.",
  },
  {
    id: "ex:3", sample: true, name: "Lucía",
    type: "Pintura en tela", typeEn: "Painting on canvas",
    img: "/katho/conejos-rojos.webp", date: "2026-03-22", stars: 4,
    text: "Pidió un par de días más y valió la pena: el rojo quedó vivo, sin perder la calma de la composición.",
    textEn: "She asked for a couple of extra days and it was worth it: the red came out vivid, without losing the calm of the composition.",
  },
  {
    id: "ex:4", sample: true, name: "Andrés",
    type: "Lámina A4", typeEn: "A4 print",
    img: "/katho/rosa.webp", date: "2025-11-18", stars: 5,
    text: "Una rosa y un silencio. La lámina se ve tan bien en persona como en la foto.",
    textEn: "A rose and a quiet. The print looks as good in person as it does in the photo.",
  },
];

export type StoredReview = {
  commissionId: number;
  stars: number;
  text: string;
  name: string;
  type: string;
  img?: string;
  date: string;
};

export function averageStars(items: { stars: number }[]): number | null {
  if (!items.length) return null;
  return items.reduce((s, x) => s + x.stars, 0) / items.length;
}
