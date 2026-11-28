import { useCallback, useEffect, useMemo, useState } from "react";
import { Keypair } from "@stellar/stellar-sdk";
import * as S from "./stellar";
import { CONTRACT_ID, accLink, txLink } from "./config";
import { KATHO, artistMessage, type Artist, type CommissionType } from "./artist";

type Route = { page: "perfil" } | { page: "encargar"; type: string } | { page: "encargo"; id: number } | { page: "cert"; id: number } | { page: "artista" };
const parse = (): Route => {
  const h = location.hash;
  let m;
  if ((m = h.match(/^#\/encargo\/(\d+)/))) return { page: "encargo", id: +m[1] };
  if ((m = h.match(/^#\/certificado\/(\d+)/))) return { page: "cert", id: +m[1] };
  if ((m = h.match(/^#\/encargar\/([\w-]+)/))) return { page: "encargar", type: m[1] };
  if (h.startsWith("#/artista")) return { page: "artista" };
  return { page: "perfil" };
};
const go = (h: string) => { location.hash = h; window.scrollTo(0, 0); };
const short = (a: string) => (a ? `${a.slice(0, 4)}…${a.slice(-4)}` : "");
const num = (n: number) => n.toLocaleString("es-AR", { maximumFractionDigits: 2 });
const usd = (u: bigint | number) => `${num(S.fromUnits(u))} USDC`;
const pad = (n: number) => String(n).padStart(4, "0");
const fecha = (d: Date) => d.toLocaleDateString("es-AR", { day: "numeric", month: "long", year: "numeric" });
const hora = (d: Date) => d.toLocaleString("es-AR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const plazo = (d: number) => `${d} ${d === 1 ? "día" : "días"}`;
// Hidden demo mode for the video: ?demo=1 makes every deadline 2 minutes so the refund can be shown live.
const DEMO = new URLSearchParams(location.search).get("demo") === "1";
const STAMP = ["Esperando a Katho", "En el taller", "Entregada", "Completada", "Reembolsada"];

type Demo = { collector: string; artist: string };
type Log = { step: string; hash: string; at: number };
const logsKey = (id: number) => `cename.log.${id}`;
const getLogs = (id: number): Log[] => JSON.parse(localStorage.getItem(logsKey(id)) || "[]");
const addLog = (id: number, step: string, hash: string) => localStorage.setItem(logsKey(id), JSON.stringify([...getLogs(id), { step, hash, at: Date.now() }]));
const LOCAL_ARTIST = "cename.artist.local.v3";

function useArtist(tick: number) {
  const [remote, setRemote] = useState<Partial<Artist> | null>(null);
  const [local, setLocal] = useState<Partial<Artist> | null>(() => JSON.parse(localStorage.getItem(LOCAL_ARTIST) || "null"));
  useEffect(() => { fetch("/api/artist/katho").then((r) => r.json()).then((j: any) => setRemote(j)).catch(() => {}); }, [tick]);
  const published: Artist = { ...KATHO, ...(remote || {}) };
  const artist: Artist = { ...published, ...(local || {}) };
  const saveLocal = (v: Partial<Artist> | null) => { if (v) localStorage.setItem(LOCAL_ARTIST, JSON.stringify(v)); else localStorage.removeItem(LOCAL_ARTIST); setLocal(v); };
  return { artist, published, local, saveLocal };
}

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
  const A = useArtist(tick);

  const signer: S.Signer | null = useMemo(() => wallet ?? (demo ? S.localSigner(role === "collector" ? demo.collector : demo.artist) : null), [wallet, demo, role]);
  const demoAddrs = useMemo(() => demo ? { collector: Keypair.fromSecret(demo.collector).publicKey(), artist: Keypair.fromSecret(demo.artist).publicKey() } : null, [demo]);
  const mine = useMemo(() => [wallet?.address, demoAddrs?.collector, demoAddrs?.artist].filter(Boolean) as string[], [wallet, demoAddrs]);
  const artistAddrs = useMemo(() => [A.artist.address, A.published.address, KATHO.address, demoAddrs?.artist].filter(Boolean) as string[], [A.artist.address, A.published.address, demoAddrs]);
  const nameOf = (a: string) => (artistAddrs.includes(a) ? "Katho" : mine.includes(a) ? "vos" : short(a));

  const run = useCallback(async (label: string, fn: () => Promise<any>) => {
    setBusy(label); setToast(null);
    try { const r = await fn(); refresh(); return r; }
    catch (e: any) { setToast({ msg: e?.message || String(e), err: true }); }
    finally { setBusy(""); }
  }, []);
  const pickRole = (r: "collector" | "artist") => { setRole(r); localStorage.setItem("cename.role", r); };

  const setupDemo = () => run("Preparando tus cuentas de prueba…", async () => {
    const d: Demo = { collector: Keypair.random().secret(), artist: Keypair.random().secret() };
    const c = S.localSigner(d.collector), a = S.localSigner(d.artist);
    await Promise.all([S.fundWithFriendbot(c.address), S.fundWithFriendbot(a.address)]);
    await Promise.all([S.ensureTrustline(c), S.ensureTrustline(a)]);
    localStorage.setItem("cename.demo", JSON.stringify(d)); setDemo(d); setWallet(null); pickRole("collector");
    const h = await S.requestUsdc(c.address);
    setToast({ msg: "Listo. Tenés 20 USDC de prueba para encargar.", hash: h });
  });
  const connect = () => run("Abriendo Freighter…", async () => { setWallet(await S.freighterSigner()); });
  const prepare = () => run("Preparando tu cuenta…", async () => {
    if (!signer) return;
    await S.fundWithFriendbot(signer.address).catch(() => {});
    await S.ensureTrustline(signer);
    setToast({ msg: "Te enviamos 20 USDC de prueba.", hash: await S.requestUsdc(signer.address) });
  });
  const ctx = { signer, wallet, demo: demoAddrs, role, pickRole, setupDemo, connect, prepare, busy, tick, run, setToast, mine, nameOf, A };

  return (
    <div className="paper">
      <header className="top">
        <a className="logo" href="#/">CENAME</a>
        <span className="tag">red de prueba · Stellar</span>
      </header>
      <WalletBar {...ctx} disconnect={() => setWallet(null)} />
      {toast && (
        <div className={`note ${toast.err ? "err" : ""}`} role="status">
          <span>{toast.msg}</span>
          {toast.hash && <a href={txLink(toast.hash)} target="_blank" rel="noreferrer">ver en Stellar Expert ↗</a>}
          <button className="x" onClick={() => setToast(null)} aria-label="Cerrar">×</button>
        </div>
      )}
      {busy && <div className="note busy" role="status"><span className="dots" />{busy}</div>}
      <main>
        {route.page === "perfil" && <Profile {...ctx} />}
        {route.page === "encargar" && <Letter typeId={route.type} {...ctx} />}
        {route.page === "encargo" && <Ticket id={route.id} {...ctx} />}
        {route.page === "cert" && <Cert id={route.id} {...ctx} />}
        {route.page === "artista" && <ArtistMode {...ctx} />}
      </main>
      <footer className="foot">
        <p>CENAME usa la red de prueba de Stellar: los USDC no tienen valor real.</p>
        <p><a href={accLink(CONTRACT_ID)} target="_blank" rel="noreferrer">contrato {short(CONTRACT_ID)} ↗</a> · <a href="https://github.com/luloxi/cename" target="_blank" rel="noreferrer">código ↗</a> · <a href="#/artista">modo artista</a></p>
      </footer>
    </div>
  );
}

function WalletBar({ signer, wallet, demo, role, pickRole, setupDemo, connect, prepare, busy, tick, disconnect }: any) {
  const [bal, setBal] = useState<number | null | undefined>(undefined);
  const [open, setOpen] = useState(false);
  useEffect(() => { setBal(undefined); if (signer) S.usdcBalance(signer.address).then(setBal); }, [signer?.address, tick]);
  if (!signer) return (
    <div className="bar">
      {!open ? <button className="chip" onClick={() => setOpen(true)}>entrar para encargar</button> : (
        <div className="enter">
          <button className="btn ink" disabled={!!busy} onClick={setupDemo}>Usar cuentas de prueba</button>
          <button className="btn" disabled={!!busy} onClick={connect}>Conectar Freighter</button>
        </div>
      )}
    </div>
  );
  const low = bal === null || bal === -1 || (bal !== undefined && bal < 2);
  return (
    <div className="bar">
      {!wallet && demo && (
        <div className="switch" role="tablist" aria-label="Mirando como">
          <button role="tab" aria-selected={role === "collector"} className={role === "collector" ? "on" : ""} onClick={() => pickRole("collector")}>Coleccionista</button>
          <button role="tab" aria-selected={role === "artist"} className={role === "artist" ? "on" : ""} onClick={() => pickRole("artist")}>Katho</button>
        </div>
      )}
      <a className="chip mono" href={accLink(signer.address)} target="_blank" rel="noreferrer">{short(signer.address)} · {bal === undefined ? "…" : low && (bal === null || bal === -1) ? "sin USDC" : `${num(bal as number)} USDC`}</a>
      {low && <button className="chip" disabled={!!busy} onClick={prepare}>pedir USDC de prueba</button>}
      {wallet ? <button className="chip ghost" onClick={disconnect}>salir</button> : <button className="chip ghost" disabled={!!busy} onClick={connect}>usar Freighter</button>}
    </div>
  );
}

function Profile(ctx: any) {
  const { A, mine, tick, signer, nameOf } = ctx;
  const a: Artist = A.artist;
  const [zoom, setZoom] = useState<number | null>(null);
  useEffect(() => {
    if (zoom === null) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setZoom(null); if (e.key === "ArrowRight") setZoom((z) => (z! + 1) % a.works.length); if (e.key === "ArrowLeft") setZoom((z) => (z! - 1 + a.works.length) % a.works.length); };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }, [zoom]);
  return (
    <>
      <section className="hero">
        <div className="sun" aria-hidden /><div className="band" aria-hidden /><div className="star" aria-hidden>★</div>
        <p className="label">el link de las artistas visuales</p>
        <div className="hero-in">
          <img className="avatar" src={a.avatar} alt={`${a.name}, retrato`} width={168} height={168} />
          <div>
            <h1>{a.name}</h1>
            <p className="sub">{a.tagline} · {a.place}</p>
          </div>
        </div>
        <p className="claim">Todas sus redes, sus obras destacadas y encargos con el pago guardado. Cada obra encargada nace con certificado de origen en Stellar, lista para registrar y enviar.</p>
      </section>

      <section className="block linkhub" aria-label="Links">
        <a className="biglink portfolio" href={a.portfolio.url} target="_blank" rel="noreferrer">
          <span className="label">portfolio</span>
          <b>{a.portfolio.url.replace(/^https?:\/\//, "")}</b>
          <span className="small">{a.portfolio.note}</span>
          <span className="arrow" aria-hidden>↗</span>
        </a>
        <a className="biglink commission" href="#encargar">
          <b>Encargale una obra</b><span className="small">pago guardado hasta que la recibas</span><span className="arrow" aria-hidden>↓</span>
        </a>
        <ul className="linklist">
          {a.links.map((l) => <li key={l.url}><a className="biglink" href={l.url} target="_blank" rel="noreferrer"><b>{l.label}</b><span className="small">{l.handle}</span><span className="arrow" aria-hidden>↗</span></a></li>)}
        </ul>
      </section>

      <section className="block">
        <h2 className="h">Obras destacadas</h2>
        <p className="lede">Los originales llevan certificado de autenticidad firmado por Katho.</p>
        <div className="gallery">
          {a.works.map((w, i) => (
            <button key={w.src} className="work" onClick={() => setZoom(i)} aria-label={`Ver ${w.title}`}>
              <img src={w.src} alt={w.title} loading="lazy" />
              <span className="cap">{w.title}{w.certified && <span className="seal-tag">✓ original certificado</span>}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="block" id="encargar">
        <h2 className="h">Encargale una obra</h2>
        <p className="lede">Elegí el tipo de obra. Katho ya definió el precio y el plazo: vos solo le contás qué imaginás. Tu pago queda guardado hasta que recibas la obra, y la obra nace con su certificado de origen.</p>
        <div className="types">
          {a.types.map((t: CommissionType) => (
            <a key={t.id} className={`type ${t.color}`} href={`#/encargar/${t.id}`}>
              <span className="label">{t.medium}</span>
              <h3>{t.name}</h3>
              <p>{t.blurb}</p>
              <dl className="terms">
                <div><dt>valor</dt><dd>{num(t.priceUsdc)} USDC</dd></div>
                <div><dt>anticipo</dt><dd>{t.advancePct}%</dd></div>
                <div><dt>entrega</dt><dd>{plazo(t.deliveryDays)}</dd></div>
                <div><dt>regalías</dt><dd>{t.royaltyPct}%</dd></div>
              </dl>
              <span className="go">Encargar →</span>
            </a>
          ))}
        </div>
      </section>

      {a.donation.enabled && <Donate {...ctx} />}

      <section className="block about">
        <h2 className="h">Sobre Katho</h2>
        <p className="bio">{a.bio}</p>
        <ul className="awards">{a.awards.map((w) => <li key={w}>✦ {w}</li>)}</ul>
      </section>

      {signer && <Letters mine={mine} tick={tick} nameOf={nameOf} />}

      {zoom !== null && (
        <div className="lightbox" onClick={() => setZoom(null)} role="dialog" aria-label={a.works[zoom].title}>
          <figure onClick={(e) => e.stopPropagation()}>
            <img src={a.works[zoom].src} alt={a.works[zoom].title} />
            <figcaption><b>{a.works[zoom].title}</b>{a.works[zoom].detail && <span>{a.works[zoom].detail}</span>}</figcaption>
            <div className="lb-nav">
              <button className="chip" onClick={() => setZoom((zoom - 1 + a.works.length) % a.works.length)}>← anterior</button>
              <button className="chip" onClick={() => setZoom(null)}>cerrar</button>
              <button className="chip" onClick={() => setZoom((zoom + 1) % a.works.length)}>siguiente →</button>
            </div>
          </figure>
        </div>
      )}
    </>
  );
}

function Donate({ A, signer, run, setToast, busy, setupDemo, connect }: any) {
  const a: Artist = A.artist;
  const [free, setFree] = useState("");
  const give = (amount: number) => {
    if (!(amount > 0) || amount > 50) return setToast({ msg: "Elegí un monto entre 0,1 y 50 USDC de prueba.", err: true });
    if (signer.address === a.address) return setToast({ msg: "Esa es la cuenta de Katho. Pasá a Coleccionista para donar.", err: true });
    run("Enviando tu donación…", async () => { const h = await S.donate(signer, a.address, amount); setToast({ msg: `Gracias. Le llegaron ${num(amount)} USDC a Katho.`, hash: h }); setFree(""); });
  };
  return (
    <section className="block">
      <div className="sheet donate">
        <p className="label">apoyá su arte</p>
        <h2 className="h">Invitale un café a Katho</h2>
        <p>Si te gusta lo que hace, podés mandarle una donación. Le llega directo, sin intermediarios.</p>
        {signer ? (
          <div className="donate-row">
            <button className="btn ink" disabled={!!busy} onClick={() => give(+a.donation.suggestedUsdc)}>Donar {num(+a.donation.suggestedUsdc)} USDC</button>
            <form className="free" onSubmit={(e) => { e.preventDefault(); give(Number(free.replace(",", "."))); }}>
              <label className="sr" htmlFor="free">Otro monto en USDC</label>
              <input id="free" inputMode="decimal" placeholder="otro monto" value={free} onChange={(e) => setFree(e.target.value)} />
              <button className="btn" disabled={!!busy || !free}>Donar</button>
            </form>
          </div>
        ) : (
          <div className="enter">
            <button className="btn ink" disabled={!!busy} onClick={setupDemo}>Usar cuentas de prueba</button>
            <button className="btn" disabled={!!busy} onClick={connect}>Conectar Freighter</button>
          </div>
        )}
      </div>
    </section>
  );
}

function Letters({ mine, tick, nameOf }: { mine: string[]; tick: number; nameOf: (a: string) => string }) {
  const [items, setItems] = useState<S.Commission[] | null>(null);
  useEffect(() => {
    let off = false;
    (async () => {
      const n = await S.getCount();
      const ids = Array.from({ length: Math.min(n, 30) }, (_, i) => n - i);
      const res = await Promise.all(ids.map((i) => S.getCommission(i).catch(() => null)));
      if (!off) setItems((res.filter(Boolean) as S.Commission[]).filter((c) => mine.includes(c.collector) || mine.includes(c.artist)));
    })().catch(() => setItems([]));
    return () => { off = true; };
  }, [tick, mine.join()]);
  if (!items || items.length === 0) return null;
  return (
    <section className="block">
      <h2 className="h">Tus encargos</h2>
      <ul className="envelopes">
        {items.map((c) => (
          <li key={c.id}><a href={`#/encargo/${c.id}`}>
            <span className="mono small">N.º {pad(c.id)}</span>
            <b>{c.title}</b>
            <span className="small">de {nameOf(c.collector)} para {nameOf(c.artist)} · {usd(c.total)}</span>
            <span className={`stamp s${c.status}`}>{STAMP[c.status]}</span>
          </a></li>
        ))}
      </ul>
    </section>
  );
}

function Letter({ typeId, A, signer, demo, run, setToast, busy, setupDemo, connect }: any) {
  const a: Artist = A.artist;
  const t: CommissionType | undefined = a.types.find((x: CommissionType) => x.id === typeId);
  const [text, setText] = useState("");
  if (!t) return <section className="sheet"><p>No encontramos ese tipo de obra.</p><a href="#/">Volver al perfil</a></section>;
  const advance = (t.priceUsdc * t.advancePct) / 100;
  const artistAddr = demo ? demo.artist : a.address;
  const sign = () => {
    if (!text.trim()) return setToast({ msg: "Contale a Katho qué te imaginás, aunque sea en una línea.", err: true });
    if (signer.address === artistAddr) return setToast({ msg: "Estás mirando como Katho. Pasá a Coleccionista para encargar.", err: true });
    run("Firmando tu encargo…", async () => {
      const r = await S.createCommission(signer, {
        artist: artistAddr, title: `${t.name} · ${t.medium}`, brief: text.trim(), total: S.toUnits(t.priceUsdc), advance: S.toUnits(advance),
        deadlineSecs: DEMO ? 120 : Math.round(t.deliveryDays * 86400), royaltyBps: Math.round(t.royaltyPct * 100),
      });
      addLog(r.value, "Encargo firmado. Tu pago quedó guardado", r.hash);
      setToast({ msg: "Tu carta llegó a Katho. El pago quedó guardado.", hash: r.hash });
      go(`#/encargo/${r.value}`);
    });
  };
  return (
    <>
      <a className="back" href="#/">← perfil de Katho</a>
      <section className="sheet letter">
        <p className="date">Buenos Aires, {fecha(new Date())}</p>
        <p className="salute">Querida Katho:</p>
        <p>Me gustaría encargarte un <b>{t.name.toLowerCase()}</b> ({t.medium}).</p>
        <label className="typed">
          <span className="sr">Contale qué te imaginás</span>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={6} maxLength={400}
            placeholder="Te cuento lo que imagino: un conejito que me acompañe en el estudio, con colores de atardecer y una luna chiquita…" />
        </label>
        <p className="sign-off">Con cariño,<br /><span className="mono">{signer ? short(signer.address) : "tu firma"}</span></p>
        <div className="ticket">
          <p className="label">lo que firmás</p>
          <dl>
            <div><dt>valor de la obra</dt><dd>{num(t.priceUsdc)} USDC</dd></div>
            <div><dt>Katho recibe al aceptar</dt><dd>{num(advance)} USDC</dd></div>
            <div><dt>al aprobar la obra</dt><dd>{num(t.priceUsdc - advance)} USDC</dd></div>
            <div><dt>entrega en</dt><dd>{plazo(t.deliveryDays)}</dd></div>
            <div><dt>regalías para Katho</dt><dd>{t.royaltyPct}% en reventas</dd></div>
          </dl>
          <p className="small">Si el plazo vence sin obra, recuperás lo que siga guardado.</p>
        </div>
        {signer ? (
          <button className="btn ink wide" disabled={!!busy} onClick={sign}>Firmar y guardar {num(t.priceUsdc)} USDC</button>
        ) : (
          <div className="enter">
            <p className="small">Para firmar, entrá con una cuenta:</p>
            <button className="btn ink" disabled={!!busy} onClick={setupDemo}>Usar cuentas de prueba</button>
            <button className="btn" disabled={!!busy} onClick={connect}>Conectar Freighter</button>
          </div>
        )}
      </section>
    </>
  );
}

function useNow() { const [n, setN] = useState(Date.now()); useEffect(() => { const t = setInterval(() => setN(Date.now()), 1000); return () => clearInterval(t); }, []); return n; }
function fmtLeft(ms: number) { const s = Math.max(0, Math.floor(ms / 1000)); const m = Math.floor(s / 60); if (s >= 86400) { const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600); return `${plazo(d)}${h ? ` y ${h} h` : ""}`; } return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m}:${String(s % 60).padStart(2, "0")}`; }

function Ticket({ id, signer, run, setToast, tick, busy, demo, pickRole, nameOf }: any) {
  const [c, setC] = useState<S.Commission | null | undefined>(undefined);
  const [url, setUrl] = useState("");
  const [hash, setHash] = useState("");
  const now = useNow();
  useEffect(() => { S.getCommission(id).then(setC).catch(() => setC(null)); }, [id, tick]);
  if (c === undefined) return <section className="sheet"><p className="mono">cargando el encargo…</p></section>;
  if (c === null) return <section className="sheet"><p>No encontramos el encargo N.º {pad(id)}.</p><a href="#/">Volver</a></section>;
  const me = signer?.address;
  const isArtist = me === c.artist, isCollector = me === c.collector;
  const left = (Number(c.deadline) + 10) * 1000 - now; // ledger time trails the browser clock
  const expired = left <= 0;
  const inEscrow = c.total - c.released - c.refunded;
  const logs = getLogs(id);
  const step = (label: string, fn: () => Promise<{ hash: string }>, ok: string) => run(label, async () => { const r = await fn(); addLog(id, ok, r.hash); setToast({ msg: ok, hash: r.hash }); });
  const onFile = async (e: any) => { const f = e.target.files?.[0]; if (!f) return; setHash("sha256:" + (await S.sha256(await f.arrayBuffer()))); if (!url) setUrl(f.name); };
  const next = c.status <= 1 && !expired ? "artist" : c.status === 2 ? "collector" : c.status <= 1 && expired ? "collector" : null;
  const nudge = demo && next && ((next === "artist" && !isArtist && demo.artist === c.artist) || (next === "collector" && !isCollector && demo.collector === c.collector));
  const created = new Date(Number(c.created_at) * 1000);

  return (
    <>
      <a className="back" href="#/">← perfil de Katho</a>
      <section className="sheet ticket-sheet">
        <div className="between"><p className="mono">ENCARGO N.º {pad(c.id)}</p><span className={`stamp s${c.status}`}>{STAMP[c.status]}</span></div>
        <p className="date">{fecha(created)}</p>
        <h2 className="h">{c.title}</h2>
        <blockquote>«{c.brief}»</blockquote>
        <dl className="typed-list">
          <div><dt>de</dt><dd><a href={accLink(c.collector)} target="_blank" rel="noreferrer">{nameOf(c.collector)}</a></dd></div>
          <div><dt>para</dt><dd><a href={accLink(c.artist)} target="_blank" rel="noreferrer">{nameOf(c.artist)}</a></dd></div>
          <div><dt>valor</dt><dd>{usd(c.total)}</dd></div>
          <div><dt>guardado ahora</dt><dd><b>{usd(inEscrow)}</b></dd></div>
          <div><dt>pagado a Katho</dt><dd>{usd(c.released)}</dd></div>
          {c.refunded > 0n && <div><dt>devuelto</dt><dd>{usd(c.refunded)}</dd></div>}
          <div><dt>plazo</dt><dd>{c.status === 2 || c.status === 3 ? "cumplido" : c.status === 4 || expired ? "vencido" : `vence en ${fmtLeft(left)}`}</dd></div>
          <div><dt>regalías</dt><dd>{c.royalty_bps / 100}%</dd></div>
        </dl>
        <div className="perf" aria-hidden />

        <div className="next">
          {nudge && <p className="small">Ahora le toca a {next === "artist" ? "Katho" : "quien encargó"}. <button className="link" onClick={() => pickRole(next)}>Mirar como {next === "artist" ? "Katho" : "Coleccionista"}</button></p>}
          {!signer && <p className="small">Entrá arriba para seguir este encargo.</p>}
          {c.status === 0 && isArtist && !expired && (<>
            <p>Katho, alguien quiere una obra tuya. Si aceptás, recibís <b>{usd(c.advance)}</b> ahora para empezar.</p>
            <button className="btn ink wide" disabled={!!busy} onClick={() => step("Aceptando…", () => S.accept(signer, id), "Aceptaste y cobraste el anticipo")}>Aceptar y cobrar el anticipo</button>
          </>)}
          {c.status === 1 && isArtist && !expired && (
            <form className="form" onSubmit={(e) => { e.preventDefault(); step("Enviando la obra…", () => S.deliver(signer, id, url.trim(), hash || "url:" + url.trim()), "Entregaste la obra"); }}>
              <p>Cuando la obra esté lista, dejá el link. Si elegís el archivo, guardamos su huella para el certificado.</p>
              <label>Link a la obra<input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" required /></label>
              <label className="file">Archivo (opcional)<input type="file" accept="image/*,application/pdf" onChange={onFile} /></label>
              {hash && <p className="mono small wrap">{hash}</p>}
              <button className="btn ink wide" disabled={!!busy}>Entregar la obra</button>
            </form>
          )}
          {c.status >= 2 && c.status !== 4 && <WorkPreview url={c.work_url} />}
          {c.status === 2 && isCollector && (<>
            <p>¿Es lo que imaginabas? Al aprobarla, Katho recibe <b>{usd(inEscrow)}</b> y vos, el certificado de origen.</p>
            <button className="btn ink wide" disabled={!!busy} onClick={() => step("Aprobando…", () => S.approve(signer, id), "Aprobaste la obra. Katho cobró y tu certificado ya existe")}>Aprobar la obra</button>
          </>)}
          {(c.status === 0 || c.status === 1) && isCollector && (expired
            ? <><p>El plazo venció sin obra. Podés recuperar <b>{usd(inEscrow)}</b>.</p>
              <button className="btn rose wide" disabled={!!busy} onClick={() => step("Recuperando tu dinero…", () => S.refund(signer, id), "Recuperaste tu dinero")}>Recuperar mi dinero</button></>
            : <p className="small">Katho tiene {fmtLeft(left)} para entregar. Si no llega, recuperás lo guardado.</p>)}
          {c.status <= 1 && isArtist && expired && <p className="small">El plazo venció. Quien encargó puede recuperar lo guardado.</p>}
          {c.status === 3 && <button className="btn ink wide" onClick={() => go(`#/certificado/${c.cert_id}`)}>Ver el certificado de origen</button>}
          {c.status === 4 && <p>Este encargo se cerró y se devolvieron {usd(c.refunded)}.</p>}
        </div>

        {logs.length > 0 && (
          <div className="diary">
            <p className="label">bitácora</p>
            <ul>{logs.map((l) => <li key={l.hash}><span className="mono small">{l.at ? hora(new Date(l.at)) : ""}</span> {l.step}. <a href={txLink(l.hash)} target="_blank" rel="noreferrer">ver ↗</a></li>)}</ul>
          </div>
        )}
      </section>
    </>
  );
}

const isImg = (u: string) => /^https?:\/\/.+\.(webp|png|jpe?g|gif|avif)(\?.*)?$/i.test(u);
function WorkPreview({ url }: { url: string }) {
  if (!url) return null;
  return (
    <figure className="preview">
      {isImg(url) && <img src={url} alt="La obra entregada" loading="lazy" />}
      <figcaption className="small wrap">{url.startsWith("http") ? <a href={url} target="_blank" rel="noreferrer">{url}</a> : url}</figcaption>
    </figure>
  );
}

function Cert({ id, signer, run, setToast, tick, busy, nameOf }: any) {
  const [c, setC] = useState<S.Certificate | null | undefined>(undefined);
  const [reg, setReg] = useState("");
  useEffect(() => { S.getCertificate(id).then(setC).catch(() => setC(null)); }, [id, tick]);
  if (c === undefined) return <section className="sheet"><p className="mono">cargando el certificado…</p></section>;
  if (c === null) return <section className="sheet"><p>No encontramos el certificado N.º {pad(id)}.</p><a href="#/">Volver</a></section>;
  const d = new Date(Number(c.issued_at) * 1000);
  const isArtist = signer?.address === c.artist;
  return (
    <>
      <a className="back" href={`#/encargo/${c.commission_id}`}>← volver al encargo</a>
      <section className="sheet cert">
        <p className="label">certificado de origen · N.º {pad(c.id)}</p>
        <h2 className="title">{c.title}</h2>
        <p className="cert-text">Se certifica que esta obra fue creada por <b>{nameOf(c.artist)}</b> por encargo de <b>{nameOf(c.collector)}</b>, el {fecha(d)}, por un valor de {usd(c.amount)}. La artista recibe el {c.royalty_bps / 100}% de cada reventa.</p>
        <WorkPreview url={c.work_url} />
        <dl className="typed-list">
          <div><dt>artista</dt><dd><a href={accLink(c.artist)} target="_blank" rel="noreferrer">{short(c.artist)}</a></dd></div>
          <div><dt>pertenece a</dt><dd><a href={accLink(c.owner)} target="_blank" rel="noreferrer">{short(c.owner)}</a></dd></div>
          <div className="full"><dt>huella</dt><dd className="mono small wrap">{c.work_hash}</dd></div>
          <div className="full"><dt>registro oficial</dt><dd>{c.registry || "todavía sin cargar"}</dd></div>
        </dl>
        <img className="seal" src="/katho/sello.webp" alt="Sello de Kathonejo" width={120} height={120} />
        <p className="small"><a href={accLink(CONTRACT_ID)} target="_blank" rel="noreferrer">verificar en Stellar Expert ↗</a></p>
      </section>
      <section className="sheet">
        <details>
          <summary>Cómo registrar la obra en la Dirección Nacional del Derecho de Autor</summary>
          <ol className="howto">
            <li>Entrá a <a href="https://www.argentina.gob.ar/justicia/derechodeautor" target="_blank" rel="noreferrer">argentina.gob.ar/justicia/derechodeautor</a> y elegí el registro de obra.</li>
            <li>Iniciá el trámite con Mi Argentina o TAD y subí la obra.</li>
            <li>Cuando tengas el número de expediente, cargalo acá. Queda unido a este certificado.</li>
          </ol>
          <p className="small">Si la registraste en otro país, también podés cargar esa constancia.</p>
        </details>
        {isArtist ? (
          <form className="form" onSubmit={(e) => { e.preventDefault(); run("Guardando el registro…", async () => { const r = await S.setRegistry(signer, id, reg.trim()); setToast({ msg: "El registro quedó unido al certificado", hash: r.hash }); }); }}>
            <label>Número de expediente<input value={reg} onChange={(e) => setReg(e.target.value)} placeholder="EX-2026-12345678" required /></label>
            <button className="btn wide" disabled={!!busy}>Unir al certificado</button>
          </form>
        ) : <p className="small">Solo Katho puede cargar el número de expediente.</p>}
      </section>
    </>
  );
}

function ArtistMode({ A, signer, run, setToast, busy }: any) {
  const [draft, setDraft] = useState<Artist>(A.artist);
  useEffect(() => setDraft(A.artist), [A.artist.address, JSON.stringify(A.artist.types)]);
  const setType = (i: number, k: keyof CommissionType, v: any) => setDraft({ ...draft, types: draft.types.map((t, j) => (j === i ? { ...t, [k]: v } : t)) });
  const settings = () => ({ types: draft.types.map((t) => ({ ...t, priceUsdc: +t.priceUsdc, advancePct: +t.advancePct, deliveryDays: Math.max(1, Math.round(+t.deliveryDays)), royaltyPct: +t.royaltyPct })), bio: draft.bio, address: draft.address.trim(), donation: { enabled: !!draft.donation.enabled, suggestedUsdc: +draft.donation.suggestedUsdc || 1 } });
  const owner = A.published.address;
  const canPublish = signer && signer.address === owner;
  const publish = () => run("Firmando los cambios…", async () => {
    const s = settings(); const ts = Date.now();
    const message = artistMessage({ ...draft, ...s }, ts);
    const signature = await signer.signMessage(message);
    const r = await fetch("/api/artist/katho", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ settings: s, ts, message, signature, signer: signer.address }) });
    const j: any = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "No pudimos publicar los cambios.");
    A.saveLocal(null); setToast({ msg: "Listo, tu perfil se actualizó para todos." });
  });
  return (
    <>
      <a className="back" href="#/">← ver el perfil</a>
      <section className="sheet">
        <p className="label">modo artista</p>
        <h2 className="h">Tu taller, tus reglas</h2>
        <p>Definí qué obras ofrecés, cuánto valen, cuánto querés de anticipo, en cuántos días entregás y qué porcentaje te queda en cada reventa. Quien te encarga solo elige y te cuenta su idea.</p>
        {A.local && <p className="note">Estás viendo cambios guardados en este navegador. <button className="link" onClick={() => A.saveLocal(null)}>Descartarlos</button></p>}
        <div className="form">
          {draft.types.map((t, i) => (
            <fieldset key={t.id} className={`type-edit ${t.color}`}>
              <legend>{t.name || "Obra"}</legend>
              <label>Nombre<input value={t.name} onChange={(e) => setType(i, "name", e.target.value)} maxLength={60} /></label>
              <label>Técnica<input value={t.medium} onChange={(e) => setType(i, "medium", e.target.value)} maxLength={60} /></label>
              <label>En una frase<input value={t.blurb} onChange={(e) => setType(i, "blurb", e.target.value)} maxLength={200} /></label>
              <div className="grid4">
                <label>Valor (USDC)<input type="number" min="0.1" max="50" step="0.1" value={t.priceUsdc} onChange={(e) => setType(i, "priceUsdc", e.target.value)} /></label>
                <label>Anticipo %<input type="number" min="0" max="100" value={t.advancePct} onChange={(e) => setType(i, "advancePct", e.target.value)} /></label>
                <label>Entrega (días)<input type="number" min="1" max="365" step="1" value={t.deliveryDays} onChange={(e) => setType(i, "deliveryDays", e.target.value)} /></label>
                <label>Regalías %<input type="number" min="0" max="50" value={t.royaltyPct} onChange={(e) => setType(i, "royaltyPct", e.target.value)} /></label>
              </div>
            </fieldset>
          ))}
          <fieldset className="type-edit sol">
            <legend>Donaciones</legend>
            <label className="check"><input type="checkbox" checked={draft.donation.enabled} onChange={(e) => setDraft({ ...draft, donation: { ...draft.donation, enabled: e.target.checked } })} /> Mostrar el botón de donación en mi perfil</label>
            <label>Monto sugerido (USDC)<input type="number" min="0.5" max="50" step="0.5" value={draft.donation.suggestedUsdc} onChange={(e) => setDraft({ ...draft, donation: { ...draft.donation, suggestedUsdc: e.target.value as any } })} /></label>
          </fieldset>
          <label>Tu bio<textarea rows={4} value={draft.bio} onChange={(e) => setDraft({ ...draft, bio: e.target.value })} maxLength={800} /></label>
          <label>Dónde cobrás (dirección Stellar)<input className="mono" value={draft.address} onChange={(e) => setDraft({ ...draft, address: e.target.value })} /></label>
          <button className="btn wide" onClick={() => { A.saveLocal(settings()); setToast({ msg: "Guardado en este navegador. Mirá el perfil para ver cómo queda." }); }}>Guardar en este navegador</button>
          <button className="btn ink wide" disabled={!!busy || !canPublish} onClick={publish}>Publicar con mi firma</button>
          <p className="small">{canPublish ? "Vas a firmar un mensaje con tu cuenta. No cuesta nada." : `Para publicar para todos, entrá con la cuenta de Katho (${short(owner)}). En la demo, los cambios se guardan en este navegador.`}</p>
        </div>
      </section>
    </>
  );
}
