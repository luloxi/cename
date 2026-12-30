import { SafeImg } from "./SafeImg";
import { useEffect, useRef, useState } from "react";
import { ExampleTag } from "./ExampleLabel";
import type { Lang } from "./i18n";
import { CenameMark } from "./CenameMark";
import "./howto.css";

type Shot = { src: string; w: number; h: number; alt: string } | null;
type Sec = {
  id: string;
  title: string;
  body: string[];
  legal?: string[];
  legalHref: string;
  legalLabel: string;
  shot: Shot;
};

const WORKS = [
  { src: "/howto/manos-conejo.webp", w: 640, h: 853, es: "Manos y conejo", en: "Manos y conejo" },
  { src: "/howto/conejos-amarillos.webp", w: 640, h: 640, es: "Conejos amarillos", en: "Conejos amarillos" },
  { src: "/howto/conejos-dorados.webp", w: 640, h: 854, es: "Conejos dorados bajo la luna", en: "Conejos dorados bajo la luna" },
  { src: "/howto/conejos-rojos.webp", w: 640, h: 640, es: "Conejos de fuego", en: "Conejos de fuego" },
];

const COPY = {
  es: {
    title: "Cómo funciona",
    index: "Índice",
    legalTerms: "Ver en Legal",
    works: "Obras de Kathonejo",
    stageNames: ["Presupuesto", "Bocetos", "JPG", "Finales"],
    stageWhen: ["Al aceptar el presupuesto", "Al aprobar los bocetos", "Al entregar el JPG", "Al aprobar los finales"],
    feeMark: "4,3 %",
    forkStart: "El encargo",
    forkOk: "Todo bien",
    forkOkEnd: "Liberación al artista",
    forkStuck: "Se traba",
    forkDispute: "Disputa",
    forkRefund: "Reembolso menos la comisión",
    verify: "Verificación",
    onchain: "Registro en la red de prueba",
    sections: [
      { id: "encargo", title: "Cómo es un encargo", legalHref: "/legal#terminos" },
      { id: "etapas", title: "Pago por etapas", legalHref: "/legal#terminos" },
      { id: "comision", title: "Comisión", legalHref: "/legal#terminos" },
      { id: "reembolsos", title: "Reembolsos y vencimientos", legalHref: "/legal#terminos" },
      { id: "disputas", title: "Disputas", legalHref: "/legal#disputas" },
      { id: "certificado", title: "Certificado de origen", legalHref: "/legal#tokenizacion" },
      { id: "pesos", title: "Cobro en pesos para artistas", legalHref: "/legal#terminos" },
      { id: "cuentas", title: "Cuentas y wallets", legalHref: "/legal#terminos" },
    ],
  },
  en: {
    title: "How it works",
    index: "Index",
    legalTerms: "See it in Legal",
    works: "Works by Kathonejo",
    stageNames: ["Budget", "Sketches", "JPG", "Finals"],
    stageWhen: ["When the budget is accepted", "When the sketches are approved", "When the JPG is delivered", "When the finals are approved"],
    feeMark: "4.3%",
    forkStart: "The commission",
    forkOk: "All goes well",
    forkOkEnd: "Release to the artist",
    forkStuck: "It gets stuck",
    forkDispute: "Dispute",
    forkRefund: "Refund minus the fee",
    verify: "Verification",
    onchain: "Record on the test network",
    sections: [
      { id: "encargo", title: "How a commission works", legalHref: "/legal#terminos" },
      { id: "etapas", title: "Payment in stages", legalHref: "/legal#terminos" },
      { id: "comision", title: "Fee", legalHref: "/legal#terminos" },
      { id: "reembolsos", title: "Refunds and deadlines", legalHref: "/legal#terminos" },
      { id: "disputas", title: "Disputes", legalHref: "/legal#disputas" },
      { id: "certificado", title: "Certificate of origin", legalHref: "/legal#tokenizacion" },
      { id: "pesos", title: "Getting paid in pesos, for artists", legalHref: "/legal#terminos" },
      { id: "cuentas", title: "Accounts and wallets", legalHref: "/legal#terminos" },
    ],
  },
} as const;

// Textos legales copiados literalmente de termsBody y disputesBody (src/i18n.ts).
const LEGAL = {
  es: {
    pay: "Quien encarga deja el 100% guardado y se libera en 4 partes de 25%: al aceptar el presupuesto, al aprobar los bocetos, al entregar el JPG y al aprobar los finales.",
    fee: "La comisión de CENAME es del 4,3 % (4 % de CENAME y 0,3 % de Trustless Work) y se aplica sobre cada movimiento de fondos del encargo: cada pago que se libera al artista y cada reembolso. Si un encargo se cancela o vence, quien lo encargó recupera los fondos que todavía no se liberaron, menos esa comisión.",
    first: "El primer tramo se libera al artista cuando acepta el presupuesto. Desde ese momento es suyo: la plataforma no puede reembolsarlo.",
    others: "Cada uno de los otros tramos sigue guardado hasta su hito. Si vence el plazo sin los finales, quien encargó recupera lo que todavía no se liberó, menos la comisión del 4,3 %. Lo ya liberado no vuelve. Antes de que el artista acepte, se puede recuperar lo no liberado, menos la comisión del 4,3 % si vence el plazo.",
    ext: "El artista puede pedir oficialmente más tiempo, con una nueva fecha y un motivo. Si quien encargó la acepta, el plazo se extiende y el reembolso respeta esa nueva fecha. Si la rechaza, el plazo no cambia.",
    delivery: "Cuando el artista entregó los finales dentro del plazo, ya no se puede pedir reembolso: solo queda aprobarlos.",
    cert: "Al aprobar los finales nace un certificado de origen digital a nombre de quien encargó, con verificación pública.",
    public: "Los encargos y certificados quedan en un registro público verificable. El título, el monto, las fechas, las cuentas de quien encarga y del artista, el link de la obra y su huella los puede ver cualquiera, y no se pueden borrar ni cambiar después.",
    dWho: "El equipo de CENAME, como árbitro neutral. No representa ni al cliente ni al artista.",
    dTime: "La disputa se abre hasta 7 días después de la entrega o del vencimiento del plazo. Cada parte tiene 3 días para responder y mandar su versión. CENAME resuelve dentro de los 5 días siguientes.",
    dWhat: "El brief acordado, las entregas, los mensajes entre las partes y el historial del encargo.",
    dOut: "El pago guardado se libera al artista, se devuelve al cliente o se reparte con un acuerdo parcial, según lo que muestre la evidencia.",
  },
  en: {
    pay: "Whoever commissions leaves 100% held and it is released in 4 parts of 25%: when the budget is accepted, when the sketches are approved, when the JPG is delivered and when the finals are approved.",
    fee: "The CENAME fee is 4.3% (4% CENAME and 0.3% Trustless Work) and applies to every movement of the commission's funds: each payment released to the artist and each refund. If a commission is cancelled or expires, whoever commissioned it recovers the funds that have not yet been released, minus that fee.",
    first: "The first part is released to the artist when the artist accepts the budget. From then on it belongs to the artist: the platform cannot refund it.",
    others: "Each of the other parts stays held until its milestone. If the deadline passes without the finals, whoever commissioned recovers what has not yet been released, minus the 4.3% commission. What was already released does not come back. Before the artist accepts, what has not been released can be recovered, minus the 4.3% commission, if the deadline passes.",
    ext: "The artist can officially ask for more time, with a new date and a reason. If whoever commissioned accepts, the deadline is extended and refunds respect that new date. If whoever commissioned rejects it, the deadline stays the same.",
    delivery: "Once the artist delivered the finals within the deadline, no refund can be requested: they can only be approved.",
    cert: "When the finals are approved, a digital certificate of origin is issued to whoever commissioned, with public verification.",
    public: "Commissions and certificates sit in a public, verifiable record. The title, the amount, the dates, the accounts of whoever commissions and of the artist, the link to the work and its fingerprint can be seen by anyone, and cannot be deleted or changed afterwards.",
    dWho: "The CENAME team, as a neutral arbiter. It represents neither the client nor the artist.",
    dTime: "A dispute can be opened up to 7 days after delivery or after the deadline passes. Each side has 3 days to reply and send their side. CENAME resolves it within the following 5 days.",
    dWhat: "The agreed brief, the deliveries, the messages between both sides and the commission history.",
    dOut: "The held payment is released to the artist, returned to the client, or split as a partial agreement, depending on what the evidence shows.",
  },
};

const BODY = {
  es: [
    ["Elegís un encargo en el perfil de un artista y contás qué imaginás.", "Pagás el total, que queda guardado, y el artista acepta.", "El artista entrega por etapas, vos aprobás y al final recibís la obra con su certificado de origen."],
    [],
    [],
    [],
    ["Quien encargó puede abrir una disputa desde el encargo."],
    [],
    ["El artista puede pasar lo cobrado a pesos argentinos desde Fondos, con su QR de cobro."],
    ["Podés entrar con Google o con tu wallet Varial. Con Google, CENAME crea tu cuenta de pagos. Con Varial, firmás vos cada paso."],
  ],
  en: [
    ["You pick a commission on an artist's profile and tell them what you imagine.", "You pay the full amount, which stays held, and the artist accepts.", "The artist delivers in stages, you approve, and at the end you get the piece with its certificate of origin."],
    [],
    [],
    [],
    ["Whoever commissioned can open a dispute from the commission."],
    [],
    ["Artists can turn what they earned into Argentine pesos from Funds, with their payment QR."],
    ["You can sign in with Google or with your Varial wallet. With Google, CENAME creates your payment account. With Varial, you sign each step yourself."],
  ],
};

function useActive(count: number) {
  const [active, setActive] = useState(0);
  const refs = useRef<(HTMLElement | null)[]>([]);
  useEffect(() => {
    const els = refs.current.filter(Boolean) as HTMLElement[];
    if (!els.length || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.i));
    }, { rootMargin: "-45% 0px -45% 0px", threshold: 0 });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [count]);
  return { active, refs };
}

function Stages({ lang }: { lang: Lang }) {
  const c = COPY[lang];
  const [filled, setFilled] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { setFilled(4); return; }
    let raf = 0;
    const calc = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const start = innerHeight * 0.85, end = innerHeight * 0.35;
      const p = Math.min(1, Math.max(0, (start - r.top) / (start - end + r.height * 0.5)));
      setFilled(Math.min(4, Math.ceil(p * 4 - 0.001)));
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(calc); };
    calc();
    addEventListener("scroll", on, { passive: true });
    addEventListener("resize", on);
    return () => { removeEventListener("scroll", on); removeEventListener("resize", on); if (raf) cancelAnimationFrame(raf); };
  }, []);
  return (
    <div className="hw-stages" ref={ref}>
      <ol className="hw-bar" aria-label={lang === "en" ? "Payment stages" : "Etapas de pago"}>
        {[0, 1, 2, 3].map((i) => (
          <li key={i} className={i < filled ? "on" : ""}>
            <span className="hw-bar-fill" aria-hidden />
            <b>25 %</b>
            <span className="hw-bar-name">{c.stageNames[i]}</span>
            <span className="hw-bar-when">{c.stageWhen[i]}</span>
            <span className="hw-bar-fee">{c.feeMark}</span>
          </li>
        ))}
      </ol>
      <ol className="hw-works" aria-label={c.works}>
        {WORKS.map((w, i) => (
          <li key={w.src} className={i < filled ? "on" : ""}>
            <SafeImg src={w.src} width={w.w} height={w.h} loading="lazy" decoding="async" alt={lang === "en" ? w.en : w.es} />
            <span>{lang === "en" ? w.en : w.es}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Fork({ lang }: { lang: Lang }) {
  const c = COPY[lang];
  return (
    <div className="hw-fork" role="img" aria-label={c.forkStart + ": " + c.forkOk + ", " + c.forkOkEnd + ". " + c.forkStuck + ", " + c.forkDispute + ", " + c.forkRefund}>
      <svg viewBox="0 0 120 260" preserveAspectRatio="none" aria-hidden>
        <g fill="none" stroke="currentColor" strokeWidth="1" vectorEffect="non-scaling-stroke">
          <path d="M0 130 H30" vectorEffect="non-scaling-stroke" />
          <path d="M30 130 C60 130 50 60 80 60 H120" vectorEffect="non-scaling-stroke" />
          <path d="M30 130 C60 130 50 200 80 200 H120" vectorEffect="non-scaling-stroke" />
        </g>
      </svg>
      <span className="hw-fork-start">{c.forkStart}</span>
      <span className="hw-fork-ok">{c.forkOk} <span aria-hidden>→</span> {c.forkOkEnd}</span>
      <span className="hw-fork-stuck">{c.forkStuck} <span aria-hidden>→</span> {c.forkDispute} <span aria-hidden>→</span> {c.forkRefund}</span>
    </div>
  );
}


function Certificate({ lang }: { lang: Lang }) {
  const en = lang === "en";
  const mint = "https://stellar.expert/explorer/testnet/tx/1b1a4fc538a844accef10fc134674002063134c3746f1d4671444094ec24a70f";
  const meta = "https://gateway.pinata.cloud/ipfs/bafkreigjzozp4ug2jbcznbd5b6qqayq5ws34o6r5x4476rctjl3cff5mou";
  const page = "/@demo_coleccion_ipfs#/certificado/100006";
  return (
    <div className="hw-cert">
      <a className="hw-cert-doc image-link" href={page}>
        <SafeImg src="/howto/cert-100006.webp" width={980} height={1379} loading="lazy" decoding="async" alt={en ? "Certificate of origin no. 100006, demo" : "Certificado de origen n.º 100006, de demostración"} />
      </a>
      <dl className="hw-cert-verify">
        <div>
          <dt>{en ? "Certificate" : "Certificado"} <ExampleTag lang={lang} /></dt>
          <dd><a href={page}>{en ? "No. 100006" : "N.º 100006"}</a></dd>
        </div>
        <div>
          <dt>{en ? "Record on the test network" : "Registro en la red de prueba"}</dt>
          <dd><a href={mint} target="_blank" rel="noreferrer">1b1a4fc5…a70f</a></dd>
        </div>
        <div>
          <dt>IPFS</dt>
          <dd><a href={meta} target="_blank" rel="noreferrer">ipfs://bafkreigjzozp4ug2jbcznbd5b6qqayq5ws34o6r5x4476rctjl3cff5mou</a></dd>
        </div>
      </dl>
    </div>
  );
}

function ExampleCommissions({ lang }: { lang: Lang }) {
  const en = lang === "en";
  const examples = [
    { id: 100017, slug: "kathonejo", tx: "4a0ec0ef6e90fec074e191290f2aa4ad7848b549727fb6c0035e9943f8f384c4" },
    { id: 100019, slug: "demo_coleccion_ipfs", tx: "143a1123f8a575336da329e9bb178fca3fd2d6d149357a09097a87ce9f2c1520" },
  ];
  return (
    <dl className="hw-cert-verify hw-examples" aria-label={en ? "Example transactions" : "Transacciones de ejemplo"}>
      {examples.map((e) => (
        <div key={e.id}>
          <dt><a href={"/@" + e.slug + "#/encargo/" + e.id}>{en ? "Commission" : "Encargo"} {en ? "No." : "N.º"} {e.id}</a> <ExampleTag lang={lang} /></dt>
          <dd><a href={"https://stellar.expert/explorer/testnet/tx/" + e.tx} target="_blank" rel="noreferrer">Testnet · {e.tx.slice(0, 8)}…{e.tx.slice(-4)}</a></dd>
        </div>
      ))}
    </dl>
  );
}

export function HowItWorks({ lang }: { lang: Lang }) {
  const c = COPY[lang];
  const L = LEGAL[lang];
  const B = BODY[lang];
  const legal: string[][] = [
    [],
    [L.pay],
    [L.fee],
    [L.first, L.others, L.ext, L.delivery],
    [L.dWho, L.dTime, L.dWhat, L.dOut],
    [L.cert, L.public],
    [],
    [],
  ];
  const { active, refs } = useActive(8);
  useEffect(() => { document.title = c.title + " · CENAME"; }, [c.title]);
  useEffect(() => {
    const paper = document.querySelector(".paper");
    paper?.classList.add("hw-clip");
    return () => paper?.classList.remove("hw-clip");
  }, []);
  useEffect(() => {
    const id = decodeURIComponent(location.hash.slice(1));
    if (!id || id.startsWith("/")) return;
    const f = () => document.getElementById(id)?.scrollIntoView({ block: "start", behavior: "instant" });
    f(); const x = setTimeout(f, 300); return () => clearTimeout(x);
  }, []);
  const shots: Shot[] = [
    { src: "/howto/app-ficha.webp", w: 1100, h: 742, alt: lang === "en" ? "Commission listing on CENAME" : "Ficha de un encargo en CENAME" },
    { src: "/howto/app-etapas.webp", w: 1100, h: 1005, alt: lang === "en" ? "Payment milestones of a demo commission" : "Hitos de pago de un encargo de demostración" },
    { src: "/howto/app-etapas.webp", w: 1100, h: 1005, alt: lang === "en" ? "Fee shown on a demo commission" : "Comisión en un encargo de demostración" },
    { src: "/howto/app-encargo.webp", w: 1100, h: 1285, alt: lang === "en" ? "Demo commission waiting for the artist, funds held" : "Encargo de demostración esperando al artista, con el pago guardado" },
    { src: "/howto/app-entregas.webp", w: 1100, h: 1565, alt: lang === "en" ? "Deliveries of a completed demo commission" : "Entregas de un encargo de demostración completado" },
    { src: "/howto/cert-100006.webp", w: 980, h: 1379, alt: lang === "en" ? "Certificate of origin no. 100006" : "Certificado de origen n.º 100006" },
    { src: "/howto/app-cobro.webp", w: 656, h: 399, alt: lang === "en" ? "Getting paid in pesos" : "Cobrar en pesos" },
    { src: "/howto/app-cuentas.webp", w: 360, h: 478, alt: lang === "en" ? "Sign in with Google or Varial" : "Entrar con Google o Varial" },
  ];
  return (
    <div className="hw">
      <h1 className="hw-title"><CenameMark className="seal-mark hw-mark" />{c.title}</h1>
      <nav className="hw-index" aria-label={c.index}>
        <ol>
          {c.sections.map((s, i) => <li key={s.id}><a href={"#" + s.id}><span aria-hidden>{String(i + 1).padStart(2, "0")}</span>{s.title}</a></li>)}
        </ol>
      </nav>
      <div className="hw-story">
        <div className="hw-steps">
          {c.sections.map((s, i) => (
            <section key={s.id} id={s.id} className="hw-step" data-i={i} ref={(el) => { refs.current[i] = el; }}>
              {shots[i] && <SafeImg className="hw-shot-m" src={shots[i]!.src} width={shots[i]!.w} height={shots[i]!.h} loading="lazy" decoding="async" alt={shots[i]!.alt} />}
              <h2><CenameMark className="seal-mark hw-mark" /><span className="hw-num" aria-hidden>{String(i + 1).padStart(2, "0")}</span><span className="hw-h">{s.title}</span></h2>
              {B[i].map((p) => <p key={p}>{p}</p>)}
              {legal[i].map((p) => <p key={p} className="hw-legal">{p}</p>)}
              {s.id === "encargo" && <ExampleCommissions lang={lang} />}
              {s.id === "etapas" && <Stages lang={lang} />}
              {s.id === "reembolsos" && <Fork lang={lang} />}
              {s.id === "certificado" && <Certificate lang={lang} />}
              <a className="hw-legal-link" href={s.legalHref}>{c.legalTerms} <span aria-hidden>→</span></a>
            </section>
          ))}
        </div>
        <div className={"hw-sticky" + (active === 5 ? " hw-sticky-off" : "")} aria-hidden>
          <div className="hw-frame">
            {shots.map((s, i) => s && <SafeImg key={i} className={i === active ? "on" : ""} src={s.src} width={s.w} height={s.h} loading="lazy" decoding="async" alt="" />)}
            {!shots.some(Boolean) && <SafeImg className="on" src={WORKS[Math.min(3, Math.floor(active / 2))].src} width={640} height={640} alt="" />}
          </div>
        </div>
      </div>
    </div>
  );
}

export function LandingSteps({ lang, title }: { lang: Lang; title: string }) {
  const steps = lang === "en"
    ? ["You commission", "You pay, and the money stays held", "It is delivered in stages", "You approve", "You get the piece and the certificate"]
    : ["Encargás", "Pagás y el dinero queda resguardado", "Se entrega por etapas", "Aprobás", "Recibís la obra y el certificado"];
  const imgs = ["1-encargas-v2", "2-pago", "3-hitos", "4-aprobar", "5-certificado"];
  return (
    <section className="ex home-section land-how hw-land" id="como-funciona">
      <div className="ex-sechead"><h2 className="hw-land-h"><CenameMark className="seal-mark hw-mark" />{title}</h2><a className="ex-arrow under" href={lang === "en" ? "/how-it-works" : "/como-funciona"}>{lang === "en" ? "How it works" : "Cómo funciona"} <span aria-hidden>→</span></a></div>
      <ol className="hw-land-strip">
        {steps.map((s, i) => (
          <li key={s}>
            <SafeImg className={i === 0 ? undefined : "hw-land-light"} src={"/howto/franja-" + imgs[i] + ".webp"} width={480} height={540} loading="lazy" decoding="async" alt={s} />
            {i > 0 && <SafeImg className="hw-land-dark" src={"/howto/franja-" + imgs[i] + "-oscuro.webp"} width={480} height={540} loading="lazy" decoding="async" alt={s} />}
            <div><span className="hw-land-n" aria-hidden>{String(i + 1).padStart(2, "0")}</span><h3>{s}</h3></div>
          </li>
        ))}
      </ol>
    </section>
  );
}
