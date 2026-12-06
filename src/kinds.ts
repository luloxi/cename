// Kinds of work for the artists directory (shared by the editor, the Worker and the directory).
/** `re` runs on the accent-free lowercase offer name + technique to infer kinds when the artist picked none. */
export const KINDS = [
  { id: "retrato", es: "Retrato", en: "Portrait", re: /retrat|portrait/ },
  { id: "ilustracion", es: "Ilustración", en: "Illustration", re: /ilustr|illustr|dibujo|boceto|sketch|tinta|drawing/ },
  { id: "pintura", es: "Pintura", en: "Painting", re: /pintur|lienzo|acril|acuarel|oleo|painting|canvas|watercolor/ },
  { id: "digital", es: "Arte digital", en: "Digital art", re: /digital/ },
  { id: "escultura", es: "Escultura", en: "Sculpture", re: /escult|sculpt|3d/ },
  { id: "mural", es: "Mural", en: "Mural", re: /mural/ },
  { id: "tatuaje", es: "Tatuaje", en: "Tattoo", re: /tatu|tattoo/ },
  { id: "diseno", es: "Diseño", en: "Design", re: /dise(n|ñ)|design|\blogo|branding/ },
  { id: "fotografia", es: "Fotografía", en: "Photography", re: /foto|photo/ },
  { id: "comic", es: "Cómic", en: "Comic", re: /comic|historieta|manga/ },
  { id: "ceramica", es: "Cerámica", en: "Ceramics", re: /cerami|ceramic/ },
  { id: "animacion", es: "Animación", en: "Animation", re: /animaci|animation|motion/ },
] as const;
export const KIND_IDS: readonly string[] = KINDS.map((k) => k.id);
export const MAX_KINDS = 5;
/** Lowercase, no accents. */
export const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
/** The artist's chosen kinds, or the ones their offer types suggest. */
export function kindsOf(p: { kinds?: string[]; types?: { name?: string; medium?: string }[] }): string[] {
  const own = (p.kinds || []).filter((k) => KIND_IDS.includes(k));
  if (own.length) return own.slice(0, MAX_KINDS);
  const text = fold((p.types || []).map((t) => `${t.name || ""} ${t.medium || ""}`).join(" | "));
  return KINDS.filter((k) => k.re.test(text)).map((k) => k.id).slice(0, MAX_KINDS);
}

