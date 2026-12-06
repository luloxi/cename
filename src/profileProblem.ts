// Turns a validation Problem (src/artist.ts checkProfile) into a sentence that names the field, in ES or EN.
import type { Artist, Problem } from "./artist";

type Lang = "es" | "en";
const LEAF: Record<Lang, Record<string, string>> = {
  es: {
    name: "Nombre", tagline: "Qué hacés, en una línea", place: "Dónde estás", bio: "Tu bio", avatar: "Tu foto", slug: "Tu dirección",
    "portfolio.url": "Tu portfolio", "portfolio.note": "Nota del portfolio", googleEmail: "Email de Google",
    medium: "Técnica", blurb: "En una frase", priceUsdc: "Valor (US$)", deliveryDays: "Entrega (días)", royaltyPct: "Regalías %", img: "Foto del servicio",
    label: "Nombre de la red", url: "Link", handle: "Usuario", title: "Título", detail: "Detalle", src: "Imagen",
    "donation.suggestedUsdc": "Monto sugerido de donación (US$)", "terms.custom": "Tus términos propios",
    commissionTitle: "Título de la sección de encargos", commissionSub: "Bajada del botón de encargo", commissionLede: "Intro de los encargos", aboutTitle: "Título de tu bio",
    featuredTitle: "Título de tus obras", featuredLede: "Texto sobre tus originales", donateTitle: "Título de la donación", donateText: "Texto de la donación",
  },
  en: {
    name: "Name", tagline: "What you do, in one line", place: "Where you are", bio: "Your bio", avatar: "Your photo", slug: "Your address",
    "portfolio.url": "Your portfolio", "portfolio.note": "Portfolio note", googleEmail: "Google email",
    medium: "Technique", blurb: "In one line", priceUsdc: "Price ($)", deliveryDays: "Delivery (days)", royaltyPct: "Royalties %", img: "Offer photo",
    label: "Link name", url: "Link", handle: "Handle", title: "Title", detail: "Detail", src: "Image",
    "donation.suggestedUsdc": "Suggested donation ($)", "terms.custom": "Your own terms",
    commissionTitle: "Commissions section title", commissionSub: "Commission button subtitle", commissionLede: "Commissions intro", aboutTitle: "Bio title",
    featuredTitle: "Works title", featuredLede: "Note about your originals", donateTitle: "Donation title", donateText: "Donation text",
  },
};
const LISTS: Record<Lang, Record<string, string>> = {
  es: { links: "redes", awards: "premios", works: "obras destacadas", types: "tipos de obra", kinds: "tipos de obra elegidos" },
  en: { links: "links", awards: "awards", works: "featured works", types: "offer types", kinds: "kinds of work" },
};

/** Where the problem sits, e.g. «Boceto mágico · Valor (US$)». */
export function problemField(pr: Problem, d: Artist, lang: Lang): string {
  const L = LEAF[lang], parts = pr.path.split(".");
  const [root, idx, leaf] = parts;
  if (/^\d+$/.test(idx || "")) {
    const n = +idx;
    if (root === "types") return `${d.types?.[n]?.name?.trim() || (lang === "es" ? `Obra ${n + 1}` : `Offer ${n + 1}`)} · ${L[leaf] || leaf}`;
    if (root === "links") return `${lang === "es" ? "Red" : "Link"} ${n + 1} · ${L[leaf] || leaf}`;
    if (root === "works") return `${lang === "es" ? "Obra destacada" : "Featured work"} ${n + 1} · ${L[leaf] || leaf}`;
    if (root === "awards") return `${lang === "es" ? "Premio" : "Award"} ${n + 1}`;
  }
  return L[pr.path] || L[parts[parts.length - 1]] || LISTS[lang][root] || pr.path;
}

export function describeProblem(pr: Problem, d: Artist, lang: Lang): string {
  const f = problemField(pr, d, lang), es = lang === "es", n = pr.limit;
  const price = pr.path.endsWith("priceUsdc") || pr.path.endsWith("suggestedUsdc");
  switch (pr.rule) {
    case "required": return es ? `Falta completar «${f}».` : `«${f}» is required.`;
    case "max": return es ? `«${f}» es muy largo: máximo ${n} caracteres.` : `«${f}» is too long: ${n} characters at most.`;
    case "range":
      if (price && n === undefined) return es ? `«${f}» tiene que ser mayor que 0.` : `«${f}» must be above 0.`;
      if (price) return es ? `«${f}» tiene que ser mayor que 0 y hasta US$ ${n}.` : `«${f}» must be above 0 and up to $${n}.`;
      return es ? `«${f}» tiene que estar entre ${pr.path.endsWith("deliveryDays") ? 1 : 0} y ${n}.` : `«${f}» must be between ${pr.path.endsWith("deliveryDays") ? 1 : 0} and ${n}.`;
    case "url": return es ? `«${f}» tiene que ser un link válido (por ejemplo tunombre.com).` : `«${f}» must be a valid link (for example yourname.com).`;
    case "count": return es ? `Máximo ${n} ${LISTS.es[pr.path] || ""}.`.trim() : `At most ${n} ${LISTS.en[pr.path] || ""}.`.trim();
    default: return es ? `«${f}» no es válido.` : `«${f}» isn't valid.`;
  }
}
