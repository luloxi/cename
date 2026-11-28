import { useCallback, useEffect, useMemo, useState } from "react";
import { Keypair } from "@stellar/stellar-sdk";
import * as S from "./stellar";
import { CONTRACT_ID, accLink, txLink } from "./config";

type Route = { page: "home" } | { page: "encargo"; id: number } | { page: "cert"; id: number };
const parse = (): Route => {
  const m = location.hash.match(/^#\/(encargo|certificado)\/(\d+)/);
  if (!m) return { page: "home" };
  return m[1] === "encargo" ? { page: "encargo", id: +m[2] } : { page: "cert", id: +m[2] };
};
const go = (h: string) => { location.hash = h; window.scrollTo(0, 0); };
const short = (a: string) => (a ? `${a.slice(0, 4)}…${a.slice(-4)}` : "");
const usd = (u: bigint | number) => `${S.fromUnits(u).toLocaleString("es-AR", { maximumFractionDigits: 2 })} USDC`;
const STATUS = ["Esperando a la artista", "En proceso", "Entregada", "Completada", "Reembolsada"];

type Demo = { collector: string; artist: string };
type Log = { step: string; hash: string };
const logsKey = (id: number) => `cename.log.${id}`;
const getLogs = (id: number): Log[] => JSON.parse(localStorage.getItem(logsKey(id)) || "[]");
const addLog = (id: number, step: string, hash: string) => localStorage.setItem(logsKey(id), JSON.stringify([...getLogs(id), { step, hash }]));

export default function App() {
  const [route, setRoute] = useState<Route>(parse());
  useEffect(() => { const f = () => setRoute(parse()); addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); }, []);

  const [demo, setDemo] = useState<Demo | null>(() => JSON.parse(localStorage.getItem("cename.demo") || "null"));
  const [role, setRole] = useState<"collector" | "artist">(() => (localStorage.getItem("cename.role") as any) || "collector");
  const [wallet, setWallet] = useState<S.Signer | null>(null);
  const [toast, setToast] = useState<{ msg: string; hash?: string; err?: boolean } | null>(null);
  const [busy, setBusy] = useState("");
  const [tick, setTick] = useState(0);
  const refresh = () => setTick((t) => t + 1);

  const signer: S.Signer | null = useMemo(() => {
    if (wallet) return wallet;
    if (demo) return S.localSigner(role === "collector" ? demo.collector : demo.artist);
    return null;
  }, [wallet, demo, role]);
  const demoAddrs = useMemo(() => demo ? { collector: Keypair.fromSecret(demo.collector).publicKey(), artist: Keypair.fromSecret(demo.artist).publicKey() } : null, [demo]);
  const mine = useMemo(() => [wallet?.address, demoAddrs?.collector, demoAddrs?.artist].filter(Boolean) as string[], [wallet, demoAddrs]);

  const run = useCallback(async (label: string, fn: () => Promise<any>) => {
    setBusy(label); setToast(null);
    try { const r = await fn(); refresh(); return r; }
    catch (e: any) { setToast({ msg: e?.message || String(e), err: true }); }
    finally { setBusy(""); }
  }, []);

  const pickRole = (r: "collector" | "artist") => { setRole(r); localStorage.setItem("cename.role", r); };

  const setupDemo = () => run("Creando las cuentas de prueba…", async () => {
    const d: Demo = { collector: Keypair.random().secret(), artist: Keypair.random().secret() };
    const c = S.localSigner(d.collector), a = S.localSigner(d.artist);
    await Promise.all([S.fundWithFriendbot(c.address), S.fundWithFriendbot(a.address)]);
    await Promise.all([S.ensureTrustline(c), S.ensureTrustline(a)]);
    localStorage.setItem("cename.demo", JSON.stringify(d)); setDemo(d); setWallet(null); pickRole("collector");
    const h = await S.requestUsdc(c.address);
    setToast({ msg: "Listo: tenés 20 USDC de prueba para encargar.", hash: h });
  });

  const connect = () => run("Conectando Freighter…", async () => { const w = await S.freighterSigner(); setWallet(w); });

  const prepare = () => run("Preparando tu cuenta…", async () => {
    if (!signer) return;
    await S.fundWithFriendbot(signer.address).catch(() => {});
    await S.ensureTrustline(signer);
    const h = await S.requestUsdc(signer.address);
    setToast({ msg: "Te enviamos 20 USDC de prueba.", hash: h });
  });

  return (
    <div className="app">
      <header className="top">
        <a className="brand" href="#/" onClick={() => go("#/")}>CENAME</a>
        <span className="net">Red de prueba</span>
      </header>

      <Account {...{ signer, wallet, demo: demoAddrs, role, pickRole, setupDemo, connect, prepare, busy, tick, disconnect: () => setWallet(null) }} />

      {toast && (
        <div className={`toast ${toast.err ? "err" : ""}`} role="status">
          <span>{toast.msg}</span>
          {toast.hash && <a href={txLink(toast.hash)} target="_blank" rel="noreferrer">Ver en Stellar Expert ↗</a>}
          <button className="x" onClick={() => setToast(null)} aria-label="Cerrar">×</button>
        </div>
      )}
      {busy && <div className="busy" role="status"><span className="spin" />{busy}</div>}

      {route.page === "home" && <Home {...{ signer, demo: demoAddrs, run, setToast, mine, tick, busy }} />}
      {route.page === "encargo" && <CommissionView id={route.id} {...{ signer, run, setToast, tick, busy, demo: demoAddrs, pickRole }} />}
      {route.page === "cert" && <CertView id={route.id} {...{ signer, run, setToast, tick, busy }} />}

      <footer className="foot">
        <p>CENAME funciona en la red de prueba de Stellar: los USDC no tienen valor real.</p>
        <p><a href={accLink(CONTRACT_ID)} target="_blank" rel="noreferrer">Contrato {short(CONTRACT_ID)} ↗</a> · <a href="https://github.com/luloxi/cename" target="_blank" rel="noreferrer">Código ↗</a></p>
      </footer>
    </div>
  );
}

function Account(p: any) {
  const { signer, wallet, demo, role, pickRole, setupDemo, connect, prepare, busy, tick, disconnect } = p;
  const [bal, setBal] = useState<number | null | undefined>(undefined);
  useEffect(() => { setBal(undefined); if (signer) S.usdcBalance(signer.address).then(setBal); }, [signer?.address, tick]);
  if (!signer) return (
    <section className="card account">
      <h2>Para empezar</h2>
      <p className="muted">Elegí cómo querés probarlo. Las cuentas de prueba se crean al instante y ya vienen con USDC de prueba.</p>
      <div className="row">
        <button className="btn primary" disabled={!!busy} onClick={setupDemo}>Usar cuentas de prueba</button>
        <button className="btn" disabled={!!busy} onClick={connect}>Conectar Freighter</button>
      </div>
    </section>
  );
  return (
    <section className="card account">
      {!wallet && demo && (
        <div className="roles" role="tablist" aria-label="Actuar como">
          <button role="tab" aria-selected={role === "collector"} className={role === "collector" ? "on" : ""} onClick={() => pickRole("collector")}>Coleccionista</button>
          <button role="tab" aria-selected={role === "artist"} className={role === "artist" ? "on" : ""} onClick={() => pickRole("artist")}>Artista</button>
        </div>
      )}
      <div className="who">
        <div>
          <div className="muted small">{wallet ? "Freighter" : role === "collector" ? "Cuenta de prueba · coleccionista" : "Cuenta de prueba · artista"}</div>
          <a className="mono" href={accLink(signer.address)} target="_blank" rel="noreferrer">{short(signer.address)} ↗</a>
        </div>
        <div className="bal">{bal === undefined ? "…" : bal === null || bal === -1 ? "Sin USDC" : `${bal.toLocaleString("es-AR", { maximumFractionDigits: 2 })} USDC`}</div>
      </div>
      <div className="row">
        {(bal === null || bal === -1 || (bal !== undefined && bal < 5)) && <button className="btn small" disabled={!!busy} onClick={prepare}>Pedir USDC de prueba</button>}
        {wallet ? <button className="btn small ghost" onClick={disconnect}>Desconectar</button>
          : <button className="btn small ghost" disabled={!!busy} onClick={connect}>Usar Freighter</button>}
      </div>
    </section>
  );
}

function Home({ signer, demo, run, setToast, mine, tick, busy }: any) {
  return (
    <>
      <section className="hero">
        <h1>Encargá una obra con la tranquilidad de que tu pago está resguardado.</h1>
        <p>La artista cobra un anticipo para empezar. El resto se libera cuando los dos confirman la entrega. Si el plazo vence sin obra, recuperás tu dinero. Y tu obra nace con su certificado de origen.</p>
        <ol className="steps">
          <li><b>1</b>Encargás y tu pago queda resguardado</li>
          <li><b>2</b>La artista acepta y cobra el anticipo</li>
          <li><b>3</b>Entrega la obra y vos la aprobás</li>
          <li><b>4</b>Se libera el saldo y recibís el certificado</li>
        </ol>
      </section>
      {signer && <NewCommission {...{ signer, demo, run, setToast, busy }} />}
      <CommissionList {...{ mine, tick }} />
    </>
  );
}

function NewCommission({ signer, demo, run, setToast, busy }: any) {
  const [f, setF] = useState({ artist: "", title: "Retrato a pedido", brief: "Retrato en acuarela, 30×40 cm, paleta cálida.", total: "10", advance: "30", minutes: "3", royalty: "10" });
  useEffect(() => { if (demo && !f.artist) setF((x) => ({ ...x, artist: demo.artist })); }, [demo]);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const total = Number(f.total) || 0;
  const adv = (total * (Number(f.advance) || 0)) / 100;
  const submit = (e: any) => {
    e.preventDefault();
    if (!/^G[A-Z2-7]{55}$/.test(f.artist.trim())) return setToast({ msg: "La dirección de la artista no parece válida (empieza con G).", err: true });
    if (f.artist.trim() === signer.address) return setToast({ msg: "La artista tiene que ser otra cuenta. Con las cuentas de prueba, encargá como coleccionista.", err: true });
    run("Resguardando tu pago…", async () => {
      const r = await S.createCommission(signer, {
        artist: f.artist.trim(), title: f.title.trim(), brief: f.brief.trim(), total: S.toUnits(total), advance: S.toUnits(adv),
        deadlineSecs: Math.round(Number(f.minutes) * 60), royaltyBps: Math.round(Number(f.royalty) * 100),
      });
      addLog(r.value, "Encargo y pago resguardado", r.hash);
      setToast({ msg: `Encargo #${r.value} creado. Tu pago quedó resguardado.`, hash: r.hash });
      go(`#/encargo/${r.value}`);
    });
  };
  return (
    <section className="card">
      <h2>Nuevo encargo</h2>
      <form onSubmit={submit} className="form">
        <label>Artista<input value={f.artist} onChange={set("artist")} placeholder="Dirección Stellar (G…)" required />{demo && f.artist === demo.artist && <span className="hint">Cuenta de prueba de la artista</span>}</label>
        <label>Qué obra querés<input value={f.title} onChange={set("title")} maxLength={80} required /></label>
        <label>Detalles para la artista<textarea value={f.brief} onChange={set("brief")} rows={3} maxLength={400} /></label>
        <div className="grid2">
          <label>Monto total (USDC)<input type="number" min="0.1" step="0.1" value={f.total} onChange={set("total")} required /></label>
          <label>Anticipo (%)<input type="number" min="0" max="100" value={f.advance} onChange={set("advance")} required /></label>
          <label>Plazo de entrega (minutos)<input type="number" min="1" value={f.minutes} onChange={set("minutes")} required /></label>
          <label>Regalías futuras (%)<input type="number" min="0" max="50" value={f.royalty} onChange={set("royalty")} required /></label>
        </div>
        <p className="muted small">La artista recibe {adv.toLocaleString("es-AR")} USDC al aceptar y {(total - adv).toLocaleString("es-AR")} USDC cuando aprobás la obra. Para la demo el plazo es en minutos.</p>
        <button className="btn primary wide" disabled={!!busy}>Encargar y resguardar {total} USDC</button>
      </form>
    </section>
  );
}

function CommissionList({ mine, tick }: { mine: string[]; tick: number }) {
  const [items, setItems] = useState<S.Commission[] | null>(null);
  const [all, setAll] = useState(false);
  useEffect(() => {
    let off = false;
    (async () => {
      const n = await S.getCount();
      const ids = Array.from({ length: Math.min(n, 25) }, (_, i) => n - i);
      const res = await Promise.all(ids.map((i) => S.getCommission(i).catch(() => null)));
      if (!off) setItems(res.filter(Boolean) as S.Commission[]);
    })().catch(() => setItems([]));
    return () => { off = true; };
  }, [tick]);
  const shown = (items || []).filter((c) => all || mine.includes(c.collector) || mine.includes(c.artist));
  return (
    <section className="card">
      <div className="between"><h2>{all ? "Encargos recientes" : "Tus encargos"}</h2>
        <button className="link" onClick={() => setAll(!all)}>{all ? "Ver solo los míos" : "Ver todos"}</button></div>
      {items === null ? <p className="muted">Cargando…</p> : shown.length === 0 ? <p className="muted">{all ? "Todavía no hay encargos." : "Todavía no tenés encargos. Creá el primero o tocá «Ver todos»."}</p> : (
        <ul className="list">
          {shown.map((c) => (
            <li key={c.id}><a href={`#/encargo/${c.id}`}>
              <span><b>#{c.id} {c.title}</b><span className="muted small">{usd(c.total)}</span></span>
              <span className={`pill s${c.status}`}>{STATUS[c.status]}</span>
            </a></li>
          ))}
        </ul>
      )}
    </section>
  );
}

function useNow() { const [n, setN] = useState(Date.now()); useEffect(() => { const t = setInterval(() => setN(Date.now()), 1000); return () => clearInterval(t); }, []); return n; }

function CommissionView({ id, signer, run, setToast, tick, busy, demo, pickRole }: any) {
  const [c, setC] = useState<S.Commission | null | undefined>(undefined);
  const [url, setUrl] = useState("");
  const [hash, setHash] = useState("");
  const now = useNow();
  useEffect(() => { S.getCommission(id).then(setC).catch(() => setC(null)); }, [id, tick]);
  if (c === undefined) return <section className="card"><p className="muted">Cargando encargo…</p></section>;
  if (c === null) return <section className="card"><p>No encontramos el encargo #{id}.</p><a href="#/">Volver</a></section>;
  const me = signer?.address;
  const isArtist = me === c.artist, isCollector = me === c.collector;
  const left = (Number(c.deadline) + 10) * 1000 - now; // +10s: ledger time trails the browser clock
  const expired = left <= 0;
  const inEscrow = c.total - c.released - c.refunded;
  const logs = getLogs(id);
  const step = (label: string, fn: () => Promise<{ hash: string; value: any }>, ok: string) => run(label, async () => {
    const r = await fn(); addLog(id, ok, r.hash); setToast({ msg: ok, hash: r.hash }); return r;
  });
  const onFile = async (e: any) => { const file = e.target.files?.[0]; if (!file) return; setHash("sha256:" + (await S.sha256(await file.arrayBuffer()))); if (!url) setUrl(file.name); };
  const switchTo = demo && (c.status === 0 || c.status === 1) && !isArtist && demo.artist === c.artist ? "artist"
    : demo && c.status === 2 && !isCollector && demo.collector === c.collector ? "collector"
    : demo && expired && (c.status <= 1) && !isCollector && demo.collector === c.collector ? "collector" : null;

  return (
    <>
      <a className="back" href="#/">← Volver</a>
      <section className="card">
        <div className="between"><h2>#{c.id} {c.title}</h2><span className={`pill s${c.status}`}>{STATUS[c.status]}</span></div>
        {c.brief && <p className="brief">{c.brief}</p>}
        <dl className="facts">
          <div><dt>Coleccionista</dt><dd><a className="mono" href={accLink(c.collector)} target="_blank" rel="noreferrer">{short(c.collector)}</a>{isCollector && " (vos)"}</dd></div>
          <div><dt>Artista</dt><dd><a className="mono" href={accLink(c.artist)} target="_blank" rel="noreferrer">{short(c.artist)}</a>{isArtist && " (vos)"}</dd></div>
          <div><dt>Total</dt><dd>{usd(c.total)}</dd></div>
          <div><dt>Anticipo</dt><dd>{usd(c.advance)}</dd></div>
          <div><dt>Resguardado ahora</dt><dd><b>{usd(inEscrow)}</b></dd></div>
          <div><dt>Pagado a la artista</dt><dd>{usd(c.released)}</dd></div>
          {c.refunded > 0n && <div><dt>Reembolsado</dt><dd>{usd(c.refunded)}</dd></div>}
          <div><dt>Plazo</dt><dd>{c.status === 2 || c.status === 3 ? "Cumplido" : c.status === 4 || expired ? "Vencido" : fmtLeft(left)}</dd></div>
          <div><dt>Regalías futuras</dt><dd>{c.royalty_bps / 100}%</dd></div>
        </dl>
        <Timeline s={c.status} />
      </section>

      <section className="card actions">
        {switchTo && <p className="muted small">El próximo paso es de {switchTo === "artist" ? "la artista" : "el coleccionista"}. <button className="link" onClick={() => pickRole(switchTo)}>Pasar a {switchTo === "artist" ? "Artista" : "Coleccionista"}</button></p>}
        {!signer && <p className="muted">Conectate arriba para avanzar con este encargo.</p>}
        {c.status === 0 && isArtist && !expired && (
          <><p>Al aceptar, recibís el anticipo de {usd(c.advance)} para empezar a trabajar.</p>
          <button className="btn primary wide" disabled={!!busy} onClick={() => step("Aceptando el encargo…", () => S.accept(signer, id), "Aceptaste el encargo y cobraste el anticipo")}>Aceptar y cobrar el anticipo</button></>
        )}
        {c.status === 1 && isArtist && !expired && (
          <form className="form" onSubmit={(e) => { e.preventDefault(); step("Registrando la entrega…", () => S.deliver(signer, id, url.trim(), hash || "url:" + url.trim()), "Marcaste la obra como entregada"); }}>
            <p>Cuando la obra esté lista, dejá un link y, si querés, elegí el archivo para guardar su huella.</p>
            <label>Link a la obra<input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" required /></label>
            <label className="file">Archivo de la obra (opcional)<input type="file" accept="image/*,application/pdf" onChange={onFile} /></label>
            {hash && <p className="mono small wrap">{hash}</p>}
            <button className="btn primary wide" disabled={!!busy}>Entregar la obra</button>
          </form>
        )}
        {c.status === 2 && (
          <p>Obra entregada: <a href={c.work_url.startsWith("http") ? c.work_url : undefined} target="_blank" rel="noreferrer">{c.work_url}</a></p>
        )}
        {c.status === 2 && isCollector && (
          <><p>Si la obra es lo que pediste, aprobala: se liberan {usd(inEscrow)} a la artista y recibís el certificado de origen.</p>
          <button className="btn primary wide" disabled={!!busy} onClick={() => step("Aprobando y liberando el saldo…", () => S.approve(signer, id), "Aprobaste la obra: saldo liberado y certificado emitido")}>Aprobar y liberar el saldo</button></>
        )}
        {(c.status === 0 || c.status === 1) && isCollector && (expired
          ? <><p>El plazo venció sin entrega. Podés recuperar {usd(inEscrow)}.</p>
            <button className="btn danger wide" disabled={!!busy} onClick={() => step("Recuperando tu dinero…", () => S.refund(signer, id), "Recuperaste tu dinero")}>Recuperar mi dinero</button></>
          : <p className="muted">Si vence el plazo sin entrega, vas a poder recuperar lo resguardado ({fmtLeft(left)}).</p>)}
        {c.status <= 1 && isArtist && expired && <p className="muted">El plazo venció. El coleccionista puede recuperar lo resguardado.</p>}
        {c.status === 3 && <button className="btn primary wide" onClick={() => go(`#/certificado/${c.cert_id}`)}>Ver el certificado de origen</button>}
        {c.status === 4 && <p>Este encargo se cerró con reembolso de {usd(c.refunded)}.</p>}
        {logs.length > 0 && (<div className="logs"><h3>Movimientos en la red</h3><ul>{logs.map((l) => <li key={l.hash}><a href={txLink(l.hash)} target="_blank" rel="noreferrer">{l.step} ↗</a></li>)}</ul></div>)}
      </section>
    </>
  );
}

function fmtLeft(ms: number) { const s = Math.max(0, Math.floor(ms / 1000)); const m = Math.floor(s / 60); return m >= 60 ? `vence en ${Math.floor(m / 60)} h ${m % 60} min` : `vence en ${m}:${String(s % 60).padStart(2, "0")}`; }

function Timeline({ s }: { s: number }) {
  const steps = s === 4 ? ["Encargado", "Reembolsado"] : ["Encargado", "Aceptado", "Entregado", "Aprobado"];
  const at = s === 4 ? 1 : s;
  return <ol className="tl">{steps.map((t, i) => <li key={t} className={i <= at ? "done" : ""}>{t}</li>)}</ol>;
}

function CertView({ id, signer, run, setToast, tick, busy }: any) {
  const [c, setC] = useState<S.Certificate | null | undefined>(undefined);
  const [reg, setReg] = useState("");
  useEffect(() => { S.getCertificate(id).then(setC).catch(() => setC(null)); }, [id, tick]);
  if (c === undefined) return <section className="card"><p className="muted">Cargando certificado…</p></section>;
  if (c === null) return <section className="card"><p>No encontramos el certificado #{id}.</p><a href="#/">Volver</a></section>;
  const date = new Date(Number(c.issued_at) * 1000).toLocaleString("es-AR", { dateStyle: "long", timeStyle: "short" });
  const isArtist = signer?.address === c.artist;
  return (
    <>
      <a className="back" href={`#/encargo/${c.commission_id}`}>← Volver al encargo</a>
      <section className="cert">
        <div className="seal">C</div>
        <p className="kicker">Certificado de origen · N.º {c.id}</p>
        <h2>{c.title}</h2>
        <dl className="facts">
          <div><dt>Artista</dt><dd><a className="mono" href={accLink(c.artist)} target="_blank" rel="noreferrer">{short(c.artist)}</a></dd></div>
          <div><dt>Encargada por</dt><dd><a className="mono" href={accLink(c.collector)} target="_blank" rel="noreferrer">{short(c.collector)}</a></dd></div>
          <div><dt>Pertenece a</dt><dd><a className="mono" href={accLink(c.owner)} target="_blank" rel="noreferrer">{short(c.owner)}</a></dd></div>
          <div><dt>Fecha</dt><dd>{date}</dd></div>
          <div><dt>Valor del encargo</dt><dd>{usd(c.amount)}</dd></div>
          <div><dt>Regalías para la artista</dt><dd>{c.royalty_bps / 100}% en cada reventa</dd></div>
          <div className="full"><dt>Obra</dt><dd className="wrap">{c.work_url.startsWith("http") ? <a href={c.work_url} target="_blank" rel="noreferrer">{c.work_url}</a> : c.work_url}</dd></div>
          <div className="full"><dt>Huella de la obra</dt><dd className="mono small wrap">{c.work_hash}</dd></div>
          <div className="full"><dt>Registro oficial</dt><dd>{c.registry || "Todavía sin cargar"}</dd></div>
        </dl>
        <p className="small"><a href={accLink(CONTRACT_ID)} target="_blank" rel="noreferrer">Verificar en Stellar Expert ↗</a></p>
      </section>
      <section className="card">
        <details>
          <summary>Cómo registrar la obra en la Dirección Nacional del Derecho de Autor</summary>
          <ol className="howto">
            <li>Entrá a <a href="https://www.argentina.gob.ar/justicia/derechodeautor" target="_blank" rel="noreferrer">argentina.gob.ar/justicia/derechodeautor</a> y elegí el trámite de registro de obra.</li>
            <li>Iniciá el trámite con tu cuenta de Mi Argentina o TAD y subí la obra.</li>
            <li>Cuando tengas el número de expediente, cargalo acá abajo. Queda unido a este certificado.</li>
          </ol>
          <p className="muted small">Si registraste la obra en otro país, podés cargar esa constancia igual.</p>
        </details>
        {isArtist ? (
          <form className="form" onSubmit={(e) => { e.preventDefault(); run("Guardando el registro…", async () => { const r = await S.setRegistry(signer, id, reg.trim()); setToast({ msg: "Registro oficial vinculado al certificado", hash: r.hash }); }); }}>
            <label>Número de expediente<input value={reg} onChange={(e) => setReg(e.target.value)} placeholder="Ej.: EX-2026-12345678" required /></label>
            <button className="btn wide" disabled={!!busy}>Vincular al certificado</button>
          </form>
        ) : <p className="muted small">Solo la artista puede cargar el número de expediente.</p>}
      </section>
    </>
  );
}
