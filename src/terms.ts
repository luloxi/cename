import { ESCROW_PROVIDER } from "./config.ts";

export type TermsMode = "default" | "custom" | "builder";
export type TermsBuilder = {
  revisions: 0 | 1 | 2 | 3;
  commercial: boolean;
  credit: boolean;
  reproduction: "personal" | "shared" | "artist";
  extensionDays?: 0 | 7 | 14 | 30;
  cancellation?: "before_accept" | "before_sketches" | "never_after_accept";
  shipping: "collector" | "artist" | "split";
  royalty: boolean;
};
export type ArtistTerms = { mode: TermsMode; custom?: string; builder?: Partial<TermsBuilder> };

export const DEFAULT_BUILDER: TermsBuilder = {
  revisions: 2,
  commercial: false,
  credit: true,
  reproduction: "personal",
  shipping: "collector",
  royalty: true,
};

const okRev = new Set([0, 1, 2, 3]);
const okRep = new Set(["personal", "shared", "artist"]);
const okShip = new Set(["collector", "artist", "split"]);

export function normalizeBuilder(b?: Partial<TermsBuilder> | null): TermsBuilder {
  const x = { ...DEFAULT_BUILDER, ...(b || {}) };
  return {
    revisions: (okRev.has(x.revisions as number) ? x.revisions : 2) as TermsBuilder["revisions"],
    commercial: !!x.commercial,
    credit: !!x.credit,
    reproduction: (okRep.has(x.reproduction) ? x.reproduction : "personal") as TermsBuilder["reproduction"],
    shipping: (okShip.has(x.shipping) ? x.shipping : "collector") as TermsBuilder["shipping"],
    royalty: !!x.royalty,
  };
}

export function validateTerms(t: unknown): string | null {
  if (t == null) return null;
  if (typeof t !== "object") return "terms";
  const x = t as ArtistTerms;
  if (x.mode !== "default" && x.mode !== "custom" && x.mode !== "builder") return "terms";
  if (x.custom !== undefined && (typeof x.custom !== "string" || x.custom.length > 4000)) return "terms";
  if (x.mode === "custom" && !(x.custom || "").trim()) return "terms";
  if (x.builder !== undefined) {
    if (typeof x.builder !== "object" || x.builder === null) return "terms";
    normalizeBuilder(x.builder); // drops invalid fields; ignores legacy extensionDays / cancellation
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

export function contractRules(lang: "es" | "en"): string {
  const es = ESCROW_PROVIDER === "trustless"
    ? {
      pay: "Pago. Quien encarga deja el 100% guardado y se libera por etapas. Lo que todavía no se liberó puede volver según esas reglas. Lo ya liberado no vuelve.",
      ext: "Plazo. El plazo queda fijado al firmar. Este pago protegido no incluye una prórroga oficial en las reglas de la plataforma.",
      delivery: "Entrega. Las reglas de reembolso y de cierre las aplica el pago protegido activo. No se pueden cambiar en estos términos.",
      cert: "Certificado. El certificado de origen se emite según el flujo del pago protegido, cuando corresponde.",
    }
    : {
      pay: "Pago. Quien encarga deja el 100% guardado y se libera en 4 tramos de 25%: al aceptar el presupuesto, al aprobar los bocetos, al entregar el JPG y al aprobar los finales. El primer 25% no se reembolsa una vez que el artista acepta el presupuesto. Los otros tramos sí, hasta que se liberan: si vence el plazo, vuelve lo que todavía no se liberó, menos la comisión del 4,3 %. Lo ya liberado no vuelve. Antes de que el artista acepte, se puede recuperar lo no liberado, menos la comisión del 4,3 % si vence el plazo.",
      ext: "Plazo y prórroga. El artista puede pedir una nueva fecha, con un motivo. Solo vale si quien encargó la acepta en las reglas de la plataforma. Si la rechaza, queda el plazo original. Los reembolsos siguen la fecha vigente.",
      delivery: "Entrega. Cuando el artista entregó los finales dentro del plazo, ya no se puede pedir reembolso: solo queda aprobarlos.",
      cert: "Certificado. Al aprobar los finales nace un certificado de origen digital a nombre de quien encargó.",
    };
  const en = ESCROW_PROVIDER === "trustless"
    ? {
      pay: "Payment. The collector leaves 100% held and it is released in stages. Whatever has not yet been released can come back under those rules. What was already released does not.",
      ext: "Deadline. The deadline is set when the commission is signed. This protected payment has no official extension in the platform rules.",
      delivery: "Delivery. Refund and close-out rules are those of the active protected payment. They cannot be changed in these terms.",
      cert: "Certificate. A certificate of origin is issued according to the protected payment flow.",
    }
    : {
      pay: "Payment. The collector leaves 100% held, released in four 25% stages: when the artist accepts the budget, when the sketches are approved, when the JPG is delivered, and when the finals are approved. The first 25% is not refundable once the artist accepts the budget. The other stages are, until they are released: if the deadline passes, what has not yet been released comes back, minus the 4.3% commission. What was already released does not. Before the artist accepts, what has not been released can be recovered, minus the 4.3% commission, if the deadline passes.",
      ext: "Deadline and extension. The artist can request a new date, with a reason. It only applies if the collector accepts it under the platform rules. If they decline, the original deadline stands. Refunds follow the current deadline.",
      delivery: "Delivery. Once the artist has delivered the finals within the deadline, a refund can no longer be requested: only approval remains.",
      cert: "Certificate. When the finals are approved, a digital certificate of origin is issued in the collector's name.",
    };
  const fee = lang === "en"
    ? "The CENAME fee is 4.3% (4% CENAME and 0.3% Trustless Work) and applies to every movement of the commission's funds: each payment released to the artist and each refund. If a commission is cancelled or expires, whoever commissioned it recovers the funds that have not yet been released, minus that fee."
    : "La comisión de CENAME es del 4,3 % (4 % de CENAME y 0,3 % de Trustless Work) y se aplica sobre cada movimiento de fondos del encargo: cada pago que se libera al artista y cada reembolso. Si un encargo se cancela o vence, quien lo encargó recupera los fondos que todavía no se liberaron, menos esa comisión.";
  const x = lang === "en" ? en : es;
  const net = lang === "en"
    ? "Test money. CENAME currently runs with test dollars. They have no real value."
    : "Dinero de prueba. CENAME funciona hoy con dólares de prueba. No tienen valor real.";
  return `${x.pay}\n\n${fee}\n\n${x.ext}\n\n${x.delivery}\n\n${x.cert}\n\n${net}`;
}

export function contractNote(lang: "es" | "en"): string {
  return lang === "en"
    ? "The rules above are set by the CENAME platform and cannot be changed by the text below."
    : "Las reglas de arriba las fija la plataforma CENAME y no se pueden cambiar con el texto de abajo.";
}

function builderExtras(b: TermsBuilder, lang: "es" | "en"): string {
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
    const ship = b.shipping === "collector"
      ? "If the work is physical, shipping is paid by the collector. We arrange the courier together."
      : b.shipping === "artist"
        ? "If the work is physical, I cover the shipping, unless we agree otherwise for an unusual destination."
        : "If the work is physical, we split the shipping cost. We arrange the courier together.";
    const roy = b.royalty
      ? "Royalties are a suggested percentage only if someone resells the digital certificate of origin. They are not mandatory and they do not apply to the sale of the physical work."
      : "I do not suggest royalties on the certificate of origin, and none apply to the sale of the physical work.";
    return `Revisions. ${rev}\n\nUse. ${com} ${cred}\n\nReproduction. ${rep}\n\nShipping. ${ship}\n\nRoyalties. ${roy}`;
  }
  const rev = b.revisions === 0
    ? "El precio no incluye revisiones. Cualquier pase extra se acuerda aparte."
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
  const ship = b.shipping === "collector"
    ? "Si la obra es física, el envío corre por cuenta de quien encarga. Coordinamos el correo entre las dos partes."
    : b.shipping === "artist"
      ? "Si la obra es física, el envío corre por mi cuenta, salvo un destino poco habitual que acordemos aparte."
      : "Si la obra es física, el costo del envío se reparte. Coordinamos el correo entre las dos partes.";
  const roy = b.royalty
    ? "Las regalías son un porcentaje sugerido solo para cuando alguien revende el certificado de origen digital. No son obligatorias y no aplican a la venta de la obra física."
    : "No sugiero regalías sobre el certificado de origen, y ninguna aplica a la venta de la obra física.";
  return `Revisiones. ${rev}\n\nUso. ${com} ${cred}\n\nReproducción. ${rep}\n\nEnvío. ${ship}\n\nRegalías. ${roy}`;
}

function intro(lang: "es" | "en"): string {
  return lang === "en"
    ? "These are the terms I use for commissions on CENAME."
    : "Estos son los términos con los que tomo encargos en CENAME.";
}

export function renderTerms(terms: ArtistTerms | undefined | null, lang: "es" | "en"): string {
  const mode = terms?.mode || "default";
  const rules = contractRules(lang);
  if (mode === "custom") {
    const c = (terms?.custom || "").trim();
    if (c) return `${intro(lang)}\n\n${rules}\n\n${contractNote(lang)}\n\n${c}`;
  }
  if (mode === "builder") {
    return `${intro(lang)}\n\n${rules}\n\n${builderExtras(normalizeBuilder(terms?.builder), lang)}`;
  }
  return `${intro(lang)}\n\n${rules}`;
}

export async function hashTerms(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
