// Per-artist terms: suggested defaults (from /terminos), free text, or a simple contract builder.
export type TermsMode = "default" | "custom" | "builder";
export type TermsBuilder = {
  revisions: 0 | 1 | 2 | 3;
  commercial: boolean;
  credit: boolean;
  reproduction: "personal" | "shared" | "artist";
  extensionDays: 0 | 7 | 14 | 30;
  cancellation: "before_accept" | "before_sketches" | "never_after_accept";
  shipping: "collector" | "artist" | "split";
  royalty: boolean;
};
export type ArtistTerms = { mode: TermsMode; custom?: string; builder?: Partial<TermsBuilder> };

export const DEFAULT_BUILDER: TermsBuilder = {
  revisions: 2,
  commercial: false,
  credit: true,
  reproduction: "personal",
  extensionDays: 14,
  cancellation: "before_accept",
  shipping: "collector",
  royalty: true,
};

const okRev = new Set([0, 1, 2, 3]);
const okExt = new Set([0, 7, 14, 30]);
const okRep = new Set(["personal", "shared", "artist"]);
const okCan = new Set(["before_accept", "before_sketches", "never_after_accept"]);
const okShip = new Set(["collector", "artist", "split"]);

export function normalizeBuilder(b?: Partial<TermsBuilder> | null): TermsBuilder {
  const x = { ...DEFAULT_BUILDER, ...(b || {}) };
  return {
    revisions: (okRev.has(x.revisions as number) ? x.revisions : 2) as TermsBuilder["revisions"],
    commercial: !!x.commercial,
    credit: !!x.credit,
    reproduction: (okRep.has(x.reproduction) ? x.reproduction : "personal") as TermsBuilder["reproduction"],
    extensionDays: (okExt.has(x.extensionDays as number) ? x.extensionDays : 14) as TermsBuilder["extensionDays"],
    cancellation: (okCan.has(x.cancellation) ? x.cancellation : "before_accept") as TermsBuilder["cancellation"],
    shipping: (okShip.has(x.shipping) ? x.shipping : "collector") as TermsBuilder["shipping"],
    royalty: !!x.royalty,
  };
}

/** Returns an error key, or null if the terms are valid (or absent). */
export function validateTerms(t: unknown): string | null {
  if (t == null) return null;
  if (typeof t !== "object") return "terms";
  const x = t as ArtistTerms;
  if (x.mode !== "default" && x.mode !== "custom" && x.mode !== "builder") return "terms";
  if (x.custom !== undefined && (typeof x.custom !== "string" || x.custom.length > 4000)) return "terms";
  if (x.mode === "custom" && !(x.custom || "").trim()) return "terms";
  if (x.builder !== undefined) {
    if (typeof x.builder !== "object" || x.builder === null) return "terms";
    normalizeBuilder(x.builder); // drops invalid fields
  }
  return null;
}

export function cleanTerms(t?: ArtistTerms | null): ArtistTerms | undefined {
  if (!t) return undefined;
  if (validateTerms(t)) return undefined;
  if (t.mode === "default") return { mode: "default" };
  if (t.mode === "custom") return { mode: "custom", custom: (t.custom || "").trim().slice(0, 4000) };
  return { mode: "builder", builder: normalizeBuilder(t.builder) };
}

const DEFAULT_ES = `Estos son los términos con los que tomo encargos en CENAME.

Pago. Quien encarga deposita el 100% en el contrato y se libera en 4 tramos de 25%: al aceptar el presupuesto, al aprobar los bocetos, al entregar el JPG y al aprobar los finales. El primer 25% no se reembolsa una vez que acepto el presupuesto. Los otros tramos sí, hasta que se liberan: si vence el plazo, vuelve todo lo que todavía no se liberó.

Plazo y prórroga. Puedo pedir más tiempo, con una nueva fecha y un motivo. Si quien encargó acepta, el plazo se extiende; si la rechaza, queda como estaba.

Entrega. Cuando entrego los finales dentro del plazo, ya no se puede pedir reembolso: solo queda aprobarlos.

Certificado y regalías. Al aprobar los finales nace un certificado de origen digital a nombre de quien encargó. Las regalías son un porcentaje sugerido solo para cuando alguien revende ese certificado: no son obligatorias y no aplican a la venta de la obra física.

Red de prueba. CENAME funciona hoy en la red de prueba de Stellar. Los dólares de prueba no tienen valor real.`;

const DEFAULT_EN = `These are the terms I use for commissions on CENAME.

Payment. The collector deposits 100% in the contract, released in four 25% stages: when I accept the budget, when the sketches are approved, when I deliver the JPG, and when the finals are approved. The first 25% is not refundable once I accept the budget. The other stages are, until they are released: if the deadline passes, whatever has not yet been released comes back.

Deadline and extension. I can officially ask for more time, with a new date and a reason. If the collector accepts, the deadline is extended; if they decline, it stays as it was.

Delivery. Once I have delivered the finals within the deadline, a refund can no longer be requested: only approval remains.

Certificate and royalties. When the finals are approved, a digital certificate of origin is issued in the collector's name. Royalties are a suggested percentage only if someone resells that certificate: they are not mandatory and they do not apply to the sale of the physical work.

Test network. CENAME currently runs on Stellar's test network. Test dollars have no real value.`;

function builderText(b: TermsBuilder, lang: "es" | "en"): string {
  if (lang === "en") {
    const rev = b.revisions === 0
      ? "The price does not include revisions; any extra pass is agreed separately."
      : b.revisions === 1
        ? "The price includes 1 revision of the sketches or finals."
        : `The price includes ${b.revisions} revisions of the sketches or finals.`;
    const com = b.commercial
      ? "The collector may use the work commercially (for example in a shop, a brand or a campaign)."
      : "The commission is for personal use. Any commercial use needs a separate written agreement.";
    const cred = b.credit
      ? "If the work is shown in public, the artist's name should be credited whenever it is reasonable to do so."
      : "Public credit to the artist is appreciated but not required.";
    const rep = b.reproduction === "personal"
      ? "The collector may reproduce the work for personal use (prints at home, a private copy). The artist keeps the right to reproduce it in their portfolio, books or editions, unless otherwise agreed."
      : b.reproduction === "shared"
        ? "Reproduction rights are shared: both the collector and the artist may reproduce the work, in good faith and without harming the other."
        : "The artist keeps the reproduction rights. The collector receives the original (or the digital file) for personal use, without the right to make editions.";
    const ext = b.extensionDays === 0
      ? "I do not offer an official extension of the deadline, except in a case we both agree to in writing."
      : `I may officially ask to extend the deadline by up to ${b.extensionDays} days, with a reason. If the collector accepts, the new date applies; if they decline, the original deadline stands.`;
    const can = b.cancellation === "before_accept"
      ? "The collector may recover the full payment if I have not yet accepted the budget and the deadline has passed. After I accept, the first 25% is mine and is not refundable; later stages that have not been released can still come back if the deadline passes."
      : b.cancellation === "before_sketches"
        ? "Until I send the sketches, the collector may cancel and recover whatever has not yet been released (the first 25% stays with me once I have accepted). After the sketches, cancellation follows the usual stage rules."
        : "After I accept the budget, the commission cannot be cancelled by the collector except if the deadline passes without delivery: then whatever has not been released comes back. The first 25% is not refundable.";
    const ship = b.shipping === "collector"
      ? "If the work is physical, shipping is paid by the collector. We arrange the courier together."
      : b.shipping === "artist"
        ? "If the work is physical, I cover the shipping, unless we agree otherwise for an unusual destination."
        : "If the work is physical, we split the shipping cost. We arrange the courier together.";
    const roy = b.royalty
      ? "Royalties are a suggested percentage only if someone resells the digital certificate of origin. They are not mandatory and they do not apply to the sale of the physical work."
      : "I do not suggest royalties on the certificate of origin, and none apply to the sale of the physical work.";
    return `These are the terms I use for commissions on CENAME.

Payment. The collector deposits 100% in the contract, released in four 25% stages: when I accept the budget, when the sketches are approved, when I deliver the JPG, and when the finals are approved. The first 25% is not refundable once I accept the budget. The other stages are, until they are released: if the deadline passes, whatever has not yet been released comes back.

Revisions. ${rev}

Use. ${com} ${cred}

Reproduction. ${rep}

Deadline and extension. ${ext}

Cancellation. ${can}

Shipping. ${ship}

Certificate. When the finals are approved, a digital certificate of origin is issued in the collector's name. ${roy}

Test network. CENAME currently runs on Stellar's test network. Test dollars have no real value.`;
  }
  const rev = b.revisions === 0
    ? "El precio no incluye revisiones; cualquier pase extra se acuerda aparte."
    : b.revisions === 1
      ? "El precio incluye 1 revisión de los bocetos o de los finales."
      : `El precio incluye ${b.revisions} revisiones de los bocetos o de los finales.`;
  const com = b.commercial
    ? "Quien encarga puede usar la obra con fines comerciales (por ejemplo en un comercio, una marca o una campaña)."
    : "El encargo es para uso personal. Cualquier uso comercial se acuerda por escrito, aparte.";
  const cred = b.credit
    ? "Si la obra se muestra en público, corresponde mencionarme como artista siempre que sea razonable."
    : "El crédito público como artista se agradece, pero no es obligatorio.";
  const rep = b.reproduction === "personal"
    ? "Quien encarga puede reproducir la obra para uso personal (copias en casa, un archivo privado). Yo conservo el derecho de reproducirla en mi portfolio, libros o ediciones, salvo que acordemos otra cosa."
    : b.reproduction === "shared"
      ? "Los derechos de reproducción son compartidos: tanto quien encarga como yo podemos reproducir la obra, de buena fe y sin perjudicar a la otra parte."
      : "Yo conservo los derechos de reproducción. Quien encarga recibe el original (o el archivo digital) para uso personal, sin derecho a hacer ediciones.";
  const ext = b.extensionDays === 0
    ? "No ofrezco una prórroga oficial del plazo, salvo un caso que acordemos por escrito."
    : `Puedo pedir oficialmente una prórroga de hasta ${b.extensionDays} días, con un motivo. Si quien encargó acepta, vale la nueva fecha; si la rechaza, queda el plazo original.`;
  const can = b.cancellation === "before_accept"
    ? "Quien encarga puede recuperar el 100% si todavía no acepté el presupuesto y venció el plazo. Después de que acepto, el primer 25% es mío y no se reembolsa; los tramos siguientes que no se hayan liberado sí pueden volver si vence el plazo."
    : b.cancellation === "before_sketches"
      ? "Hasta que envío los bocetos, quien encarga puede cancelar y recuperar lo que todavía no se liberó (el primer 25% queda conmigo una vez que acepté). Después de los bocetos, la cancelación sigue las reglas de cada tramo."
      : "Después de que acepto el presupuesto, quien encarga no puede cancelar, salvo que venza el plazo sin entrega: entonces vuelve lo que todavía no se liberó. El primer 25% no se reembolsa.";
  const ship = b.shipping === "collector"
    ? "Si la obra es física, el envío corre por cuenta de quien encarga. Coordinamos el correo entre las dos partes."
    : b.shipping === "artist"
      ? "Si la obra es física, el envío corre por mi cuenta, salvo un destino poco habitual que acordemos aparte."
      : "Si la obra es física, el costo del envío se reparte. Coordinamos el correo entre las dos partes.";
  const roy = b.royalty
    ? "Las regalías son un porcentaje sugerido solo para cuando alguien revende el certificado de origen digital. No son obligatorias y no aplican a la venta de la obra física."
    : "No sugiero regalías sobre el certificado de origen, y ninguna aplica a la venta de la obra física.";
  return `Estos son los términos con los que tomo encargos en CENAME.

Pago. Quien encarga deposita el 100% en el contrato y se libera en 4 tramos de 25%: al aceptar el presupuesto, al aprobar los bocetos, al entregar el JPG y al aprobar los finales. El primer 25% no se reembolsa una vez que acepto el presupuesto. Los otros tramos sí, hasta que se liberan: si vence el plazo, vuelve todo lo que todavía no se liberó.

Revisiones. ${rev}

Uso. ${com} ${cred}

Reproducción. ${rep}

Plazo y prórroga. ${ext}

Cancelación. ${can}

Envío. ${ship}

Certificado. Al aprobar los finales nace un certificado de origen digital a nombre de quien encargó. ${roy}

Red de prueba. CENAME funciona hoy en la red de prueba de Stellar. Los dólares de prueba no tienen valor real.`;
}

export function renderTerms(terms: ArtistTerms | undefined | null, lang: "es" | "en"): string {
  const mode = terms?.mode || "default";
  if (mode === "custom") {
    const c = (terms?.custom || "").trim();
    if (c) return c;
  }
  if (mode === "builder") return builderText(normalizeBuilder(terms?.builder), lang);
  return lang === "en" ? DEFAULT_EN : DEFAULT_ES;
}

export async function hashTerms(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
