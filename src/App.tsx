import { SafeImg } from "./SafeImg";
import { parseProfileRoute, profilePath, profileTabLabel, type ProfileTab } from "./profileRoutes";
import { artistHandle, commissionRole, commissionStatusLabel } from "./commissionLabel";
import varialIcon from "./assets/wallet-varial.webp?no-inline";
import metamaskIcon from "./assets/wallet-metamask.svg?no-inline";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Keypair } from "@stellar/stellar-sdk";
import * as S from "./stellar";
import * as API from "./api";
import * as PK from "./passkey";
import { escrow, EscrowError } from "./escrow";
import { CONTRACT_ID, DEMO_VIDEO_YT_ID, DEMO_VIDEO_YOUTUBE, CAL_URL, accLink, txLink } from "./config";
import { COPY_KEYS, KATHO, KATHO_SLUG, KINDS, KIND_IDS, LIMITS, MAX_KINDS, SLUG_RE, checkProfile, isPhysical, kindsOf, type Artist, type CommissionType, type CopyKey, type LinkItem } from "./artist";
import { Market, MarketStrip, CategoryIndex, EXPLORE } from "./Market";
import { DICTS, err, setLangGlobal, type Lang, type T } from "./i18n";
import { DNDA, TOKEN, type Page } from "./content";
import { ShareButton } from "./Share";
import { drawQr } from "./qr";
import { downloadCertificatePdf } from "./certPdf";
import { PastCommissions } from "./PastCommissions";
import { ArtistTermsBox, TermsFields } from "./TermsFields";
import { CenameMark } from "./CenameMark";
import { NewsletterForm } from "./NewsletterForm";
import { SocialLinks } from "./SocialLinks";
import { NewsletterPrompt } from "./NewsletterModal";
import { BlogRoute, isBlogPath } from "./Blog";
import { CashOut } from "./CashOut";
import { Funds } from "./Funds";
import { HowItWorks, LandingSteps } from "./HowItWorks";
import { ExampleLabel, ExampleTag } from "./ExampleLabel";
import { Price, RateLine, formatArs, formatUsdc, loadRate, setClientRate, setPriceLang, useRate, UsdcLogo } from "./Price";
import { CURRENCY_TERMS, currentUsdc, toArs, toUsdc, validRate, withRate, type PriceCurrency } from "./currency";
import { cleanTerms, hashTerms, renderTerms } from "./terms";
import { describeProblem } from "./profileProblem";
import { coverOf, filterCards, kindLabel, kindsInUse, orderCards, type DirCard } from "./directory";

type Sub = { page: "perfil" } | { page: "encargar"; type: string } | { page: "encargo"; id: number } | { page: "cert"; id: number } | { page: "artista" };
const parseSub = (): Sub => {
  const h = location.hash; let m;
  if ((m = h.match(/^#\/encargo\/(\d+)/))) return { page: "encargo", id: +m[1] };
  if ((m = h.match(/^#\/certificado\/(\d+)/))) return { page: "cert", id: +m[1] };
  if ((m = h.match(/^#\/encargar\/([\w-]+)/))) return { page: "encargar", type: m[1] };
  if (h.startsWith("#/artista")) return { page: "artista" };
  return { page: "perfil" };
};
const pathSlug = () => parseProfileRoute(location.pathname)?.slug ?? null;
const isCreate = () => /^\/(crear|create)\/?$/.test(location.pathname);
const isDirectory = () => /^\/(artistas|artists)\/?$/.test(location.pathname);
const isMarket = () => /^\/(explorar|explore)\/?$/.test(location.pathname);
if (/^\/(mercado|marketplace)\/?$/.test(location.pathname)) { const q = new URLSearchParams(location.search); const artists = q.get("ver") === "artistas" || q.get("view") === "artists"; q.delete("ver"); q.delete("view"); const qs = q.toString(); location.replace((artists ? "/artistas" : "/explorar") + (qs ? "?" + qs : "") + location.hash); }
{
  const p = location.pathname.replace(/\/$/, "");
  const legacy: Record<string, string> = { "/terminos": "terminos", "/terms": "terminos", "/tokenizacion": "tokenizacion", "/disputas": "disputas", "/disputes": "disputas" };
  if (legacy[p]) location.replace("/legal" + location.search + (location.hash && location.hash !== "#" ? location.hash : "#" + legacy[p]));
}
const isTerms = () => /^\/legal\/?$/.test(location.pathname);
const isHow = () => /^\/(como-funciona|how-it-works)\/?$/.test(location.pathname);
const infoPage = (): "dnda" | "token" | "mine" | "settings" | "funds" | "about" | "disputes" | null => {
  if (/^\/(fondos|funds)\/?$/.test(location.pathname)) return "funds"; const p = location.pathname.replace(/\/$/, ""); return p === "/disputas" || p === "/disputes" ? "disputes" : p === "/manual-dnda" ? "dnda" : p === "/tokenizacion" ? "token" : p === "/mis-encargos" ? "mine" : p === "/configuracion" || p === "/settings" ? "settings" : p === "/sobre" || p === "/about" || p === "/sobre-cename" ? "about" : null; };
const scrollTop = () => window.scrollTo({ top: 0, left: 0, behavior: "instant" });
const scrollToSection = (el: HTMLElement) => {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ block: "start", behavior: reduce ? "instant" : "smooth" });
};
const go = (h: string) => { location.hash = h; scrollTop(); };

const RETURN_KEY = "cename.return";
const AFTER_GOOGLE_KEY = "cename.afterGoogle";
const RESTORE_SCROLL_KEY = "cename.restoreScroll";
type ReturnTo = { href: string; scroll: number };
const pageHref = () => location.pathname + location.search + location.hash;
const saveReturn = () => { try { sessionStorage.setItem(RETURN_KEY, JSON.stringify({ href: pageHref(), scroll: Math.round(scrollY) })); } catch {} };
const readReturn = (): ReturnTo | null => { try { return JSON.parse(sessionStorage.getItem(RETURN_KEY) || "null"); } catch { return null; } };
const restoreReturn = () => {
  const r = readReturn();
  try { sessionStorage.removeItem(RETURN_KEY); } catch {}
  if (!r?.href) return;
  const goScroll = () => scrollTo({ top: r.scroll || 0, left: 0, behavior: "instant" });
  const stick = () => { goScroll(); requestAnimationFrame(() => requestAnimationFrame(goScroll)); setTimeout(goScroll, 0); setTimeout(goScroll, 50); setTimeout(goScroll, 150); };
  if (r.href !== pageHref()) {
    const url = new URL(r.href, location.origin);
    if (url.pathname === location.pathname && url.search === location.search) {
      if (url.hash !== location.hash) location.hash = url.hash;
      stick();
      return;
    }
    try { sessionStorage.setItem(RESTORE_SCROLL_KEY, String(r.scroll || 0)); } catch {}
    location.assign(r.href);
    return;
  }
  stick();
};

const DEMO = new URLSearchParams(location.search).get("demo") === "1";

const short = (a: string) => (a ? `${a.slice(0, 4)}…${a.slice(-4)}` : "");
const emailLocal = (e?: string) => { const s = (e || "").trim(); const i = s.indexOf("@"); return i > 0 ? s.slice(0, i) : ""; };
function selfName(me: { profile?: { name?: string } | null; session?: { name?: string; username?: string; email?: string } | null }, signer?: { address?: string } | null, fallback = "") {
  return (me.profile?.name || me.session?.name || me.session?.username || emailLocal(me.session?.email) || fallback || (signer?.address ? short(signer.address) : "")).trim();
}

const RAMPS = [
  { name: "MoneyGram", href: "https://xramps.moneygram.com/", hint: "rampMoneyGram" as const },
  { name: "Bitso", href: "https://bitso.com/ar", hint: "rampBitso" as const },
];
const SHIPPERS = ["DHL Express", "FedEx", "Correo Argentino"] as const;
type Shipping = "none" | "coordinate";
function SoonList({ items, tag, hints }: { items: { name: string; href: string; hint?: string }[]; tag: string; hints?: Record<string, string> }) {
  return (
    <ul className="soon-list">
      {items.map((x) => (
        <li key={x.name}>
          <a className="soon-item" href={x.href} target="_blank" rel="noreferrer">
            <span><b>{x.name}</b>{x.hint && hints && hints[x.hint] ? <span className="small"> {hints[x.hint]}</span> : null}</span>
            <span className="soon-tag">{tag}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
function ShipChoice({ t, value, onChange }: { t: any; value: Shipping; onChange: (v: Shipping) => void }) {
  const withShip = value === "coordinate";
  return (
    <div className="ship-block">
      <p className="label">{t.shipAsk}</p>
      <div className="ship-choice" role="radiogroup" aria-label={t.shipAsk}>
        <button type="button" role="radio" aria-checked={!withShip} className={!withShip ? "on" : ""} onClick={() => onChange("none")}>{t.shipNo}</button>
        <button type="button" role="radio" aria-checked={withShip} className={withShip ? "on" : ""} onClick={() => onChange("coordinate")}>{t.shipYes}</button>
      </div>
      {withShip && (
        <ul className="ship-opts">
          <li>
            <button type="button" className="ship-opt on" aria-pressed="true">{t.shipWithArtist}</button>
          </li>
          {SHIPPERS.map((name) => (
            <li key={name}>
              <button type="button" className="ship-opt soon" disabled>
                <span>{name}</span>
                <span className="soon-tag">{t.shipSoon}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
function termsForLetter(base: string, shipping: Shipping, note: string) {
  return shipping === "coordinate" ? `${base}\n\n${note}` : base;
}
const pad = (n: number) => String(n).padStart(4, "0");
type Demo = { collector: string; artist: string };
type Log = { step: string; hash: string; at: number };
const logsKey = (id: number) => `cename.log.${id}`;
const getLogs = (id: number): Log[] => JSON.parse(localStorage.getItem(logsKey(id)) || "[]");
const addLog = (id: number, step: string, hash: string) => localStorage.setItem(logsKey(id), JSON.stringify([...getLogs(id), { step, hash, at: Date.now() }]));
const LOCAL_ARTIST = "cename.artist.local.v3";

function usePrefs() {
  const [lang, setLangS] = useState<Lang>(() => parseProfileRoute(location.pathname)?.lang === "en" ? "en" : (localStorage.getItem("cename.lang") as Lang) || "es");
  const [theme, setThemeS] = useState<"light" | "dark">(() => (localStorage.getItem("cename.theme") as any) || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
  setLangGlobal(lang);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  useEffect(() => {
    const h = document.documentElement;
    h.classList.toggle("dark", theme === "dark");
    h.style.colorScheme = theme === "dark" ? "only dark" : "only light";
    document.querySelector('meta[name="color-scheme"]')?.setAttribute("content", theme);
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#0B0B0B" : "#F5F5F3");
  }, [theme]);
  useEffect(() => {
    if (localStorage.getItem("cename.theme")) return;
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const f = () => setThemeS(mq.matches ? "dark" : "light");
    mq.addEventListener("change", f); return () => mq.removeEventListener("change", f);
  }, []);
  return {
    lang, theme,
    setLang: (l: Lang) => { localStorage.setItem("cename.lang", l); setLangS(l); },
    setTheme: (t: "light" | "dark") => { localStorage.setItem("cename.theme", t); setThemeS(t); },
  };
}

function useProfile(slug: string | null, tick: number) {
  const [remote, setRemote] = useState<API.ProfileView | null | undefined>(undefined);
  const [local, setLocal] = useState<Partial<Artist> | null>(() => JSON.parse(localStorage.getItem(LOCAL_ARTIST) || "null"));
  useEffect(() => { if (!slug) return; API.getProfile(slug).then(setRemote).catch(() => setRemote(null)); }, [slug, tick]);
  const isKatho = slug === KATHO_SLUG;
  const kathoFallback: API.ProfileView = { ...KATHO, canEdit: false, hasGoogle: true };
  const published: API.ProfileView | null = remote === undefined
    ? (isKatho ? kathoFallback : null)
    : (remote || (isKatho ? kathoFallback : null));
  const artist: Artist | null = published ? { ...published, ...(isKatho && local ? local : {}) } : null;
  const saveLocal = (v: Partial<Artist> | null) => { if (v) localStorage.setItem(LOCAL_ARTIST, JSON.stringify(v)); else localStorage.removeItem(LOCAL_ARTIST); setLocal(v); };
  return { artist, published, loading: remote === undefined && !isKatho, local: isKatho ? local : null, saveLocal, isKatho };
}

export default function App() {
  const prefs = usePrefs();
  const t: T = DICTS[prefs.lang];
  LOCALE = prefs.lang === "en" ? "en-US" : "es-AR";
  setPriceLang(prefs.lang);
  const [sub, setSub] = useState<Sub>(parseSub());
  useEffect(() => {
    const f = () => {
      setSub(parseSub());
      if (location.hash.startsWith("#/")) {
        scrollTop();
        requestAnimationFrame(scrollTop);
      }
    };
    addEventListener("hashchange", f);
    return () => removeEventListener("hashchange", f);
  }, []);
  useEffect(() => { if (location.hash.startsWith("#/")) scrollTop(); }, []);
  const create = isCreate();
  const terms = isTerms();
  const info = infoPage();
  const dir = isDirectory();
  const blog = isBlogPath();
  const market = isMarket();
  const landing = !isHow() && !create && !terms && !info && !dir && !blog && !market && !pathSlug() && location.pathname.replace(/\/$/, "") === "";
  const rootCert = landing && /^#\/certificado\/\d+/.test(location.hash);
  if (landing && !rootCert && /^#\/./.test(location.hash)) { location.replace(`/@${KATHO_SLUG}${location.search}${location.hash}`); }
  const slug = isHow() || create || terms || info || dir || blog || market || landing ? null : pathSlug() || KATHO_SLUG;

  const [demo, setDemo] = useState<Demo | null>(() => JSON.parse(localStorage.getItem("cename.demo") || "null"));
  const [role, setRole] = useState<"collector" | "artist">(() => (localStorage.getItem("cename.role") as any) || "collector");
  const [wallet, setWallet] = useState<S.Signer | null>(null);
  const [toast, setToast] = useState<{ msg: string; hash?: string; err?: boolean } | null>(null);
  const [busy, setBusy] = useState("");
  const [tick, setTick] = useState(0);
  const [enterOpen, setEnterOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    if (!menuOpen) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setMenuOpen(false); };
    const c = (e: MouseEvent) => { const el = e.target as HTMLElement; if (el.closest("#menu a, #menu button")) setMenuOpen(false); else if (!el.closest("header.top")) setMenuOpen(false); };
    addEventListener("keydown", k); document.addEventListener("click", c);
    return () => { removeEventListener("keydown", k); document.removeEventListener("click", c); };
  }, [menuOpen]);
  const how = isHow();
  useEffect(() => {
    const sectionFromHash = () => {
      const h = location.hash;
      if (!h || h.length < 2 || h.startsWith("#/")) return null;
      let id = h.slice(1);
      try { id = decodeURIComponent(id); } catch {}
      return document.getElementById(id);
    };
    const f = () => { const el = sectionFromHash(); if (el) scrollToSection(el); };
    const timers: number[] = [];
    const schedule = () => { f(); timers.push(window.setTimeout(f, 300), window.setTimeout(f, 900)); };
    if (sectionFromHash()) {
      try { history.scrollRestoration = "manual"; } catch {}
      schedule();
    }
    const onHash = () => { if (sectionFromHash()) schedule(); };
    addEventListener("hashchange", onHash);
    return () => { removeEventListener("hashchange", onHash); timers.forEach((t) => clearTimeout(t)); };
  }, [landing]);
  const [afterGoogle, setAfterGoogle] = useState(() => { try { return sessionStorage.getItem(AFTER_GOOGLE_KEY) === "1"; } catch { return false; } });
  const [meState, setMe] = useState<API.Me>({ session: null, profile: null });
  const [meLoaded, setMeLoaded] = useState(false);
  const refresh = () => setTick((x) => x + 1);
  const P = useProfile(slug, tick);
  const openLogin = (open: boolean) => { if (open) saveReturn(); setEnterOpen(open); };
  useEffect(() => { API.me().then(setMe).catch(() => {}).finally(() => setMeLoaded(true)); }, [tick]);
  useLayoutEffect(() => {
    try {
      const raw = sessionStorage.getItem(RESTORE_SCROLL_KEY);
      if (raw == null) return;
      sessionStorage.removeItem(RESTORE_SCROLL_KEY);
      const y = +raw;
      const goY = () => scrollTo({ top: y, left: 0, behavior: "instant" });
      goY(); requestAnimationFrame(goY); setTimeout(goY, 50);
    } catch {}
  }, []);
  useEffect(() => {
    const s = meState.session;
    if (s && (s.kind === "google" || s.kind === "password") && s.address) { if (wallet?.address !== s.address) setWallet(API.embeddedSigner(s.address)); }
    else if (s && s.kind === "passkey" && s.address) { if (wallet?.address !== s.address) setWallet(PK.passkeySigner(s.address)); }
    else if (wallet?.kind === "embedded" || (wallet?.kind === "passkey" && s === null)) setWallet(null);
  }, [meState.session?.address, meState.session?.kind]);
  useEffect(() => { if (localStorage.getItem("cename.wallet") === "freighter") S.freighterSigner().then(setWallet).catch(() => {}); }, []);

  const signer: S.Signer | null = useMemo(() => wallet ?? (demo ? S.localSigner(role === "collector" ? demo.collector : demo.artist) : null), [wallet, demo, role]);
  const demoAddrs = useMemo(() => demo ? { collector: Keypair.fromSecret(demo.collector).publicKey(), artist: Keypair.fromSecret(demo.artist).publicKey() } : null, [demo]);
  const mine = useMemo(() => [wallet?.address, demoAddrs?.collector, demoAddrs?.artist].filter(Boolean) as string[], [wallet, demoAddrs]);
  const artistName = P.artist?.name?.split(/[\s·]/)[0] === "Kathonejo" ? "Katho" : P.artist?.name || t.artist;
  const artistAddrs = useMemo(() => [P.artist?.address, ...(P.isKatho ? [KATHO.address, demoAddrs?.artist] : [])].filter(Boolean) as string[], [P.artist?.address, P.isKatho, demoAddrs]);
  const [names, setNames] = useState<Record<string, string>>({});
  const resolve = (a: string) => { if (names[a] !== undefined) return; setNames((n) => ({ ...n, [a]: "" })); API.byAddress(a).then((r) => r && setNames((n) => ({ ...n, [a]: r.name }))); };
  const nameOf = (a: string) => (artistAddrs.includes(a) ? artistName : mine.includes(a) ? (t === DICTS.en ? "you" : "vos") : names[a] || t.aCollector);

  const run = useCallback(async (label: string, fn: (progress: (next: string) => void) => Promise<any>) => {
    setBusy(label); setToast(null);
    try { const r = await fn((next) => setBusy(next)); refresh(); return r; }
    catch (e: any) { setToast({ msg: EscrowError.is(e) ? err(e.code) : e?.message || String(e), err: true }); }
    finally { setBusy(""); }
  }, []);
  const pickRole = (r: "collector" | "artist") => { setRole(r); localStorage.setItem("cename.role", r); };
  useEffect(() => {
    const u = new URL(location.href);
    const guest = u.searchParams.get("invitado") === "1" || u.searchParams.get("guest") === "1";
    const c = u.searchParams.get("cuenta");
    if (c === "artista" || c === "artist") pickRole("artist");
    else if (c === "coleccionista" || c === "collector") pickRole("collector");
    if (!guest && !c) return;
    u.searchParams.delete("cuenta");
    u.searchParams.delete("invitado");
    u.searchParams.delete("guest");
    const q = u.searchParams.toString();
    history.replaceState(null, "", u.pathname + (q ? `?${q}` : "") + u.hash);
    if (guest && !localStorage.getItem("cename.demo")) setupDemo(false);
  }, [demo]);

  const setupDemo = (asArtist = false) => run(t.preparingTest, async () => {
    const d: Demo = { collector: Keypair.random().secret(), artist: Keypair.random().secret() };
    const c = S.localSigner(d.collector), a = S.localSigner(d.artist);
    await Promise.all([S.fundWithFriendbot(c.address), S.fundWithFriendbot(a.address)]);
    await Promise.all([S.ensureTrustline(c), S.ensureTrustline(a)]);
    localStorage.setItem("cename.demo", JSON.stringify(d)); setDemo(d); setWallet(null); localStorage.removeItem("cename.wallet"); pickRole(asArtist ? "artist" : "collector");
    const h = await S.requestUsdc(c.address);
    setToast({ msg: t.readyTest, hash: h });
  });
  const connect = () => run(t.openingFreighter, async () => { const w = await S.freighterSigner(); setWallet(w); localStorage.setItem("cename.wallet", "freighter"); });
  const prepare = () => run(t.preparing, async () => {
    if (!signer) return;
    await S.fundWithFriendbot(signer.address).catch(() => {});
    await S.ensureTrustline(signer);
    setToast({ msg: t.sentUsdc, hash: await S.requestUsdc(signer.address) });
  });
  const signIn = () => run(t.signingIn, async () => { if (signer) await API.loginWallet(signer); setEnterOpen(false); });
  useEffect(() => {
    if (!demo || !signer || meState.session?.address === signer.address) return;
    let cancel = false;
    API.loginWallet(signer).then(() => API.me()).then((m) => { if (!cancel) setMe(m); }).catch(() => {});
    return () => { cancel = true; };
  }, [demo, signer?.address, role]);
  useEffect(() => {
    if (!demo) return;
    API.registerGuests([S.localSigner(demo.collector), S.localSigner(demo.artist)]).catch(() => {});
  }, [demo?.collector, demo?.artist]);
  const signOut = () => run("…", async () => { await API.logout(); setWallet(null); localStorage.removeItem("cename.wallet"); PK.forgetPasskey(); setMe({ session: null, profile: null }); });
  const readyEmbedded = async (address: string) => {
    const sg = API.embeddedSigner(address);
    setWallet(sg); localStorage.removeItem("cename.wallet"); setEnterOpen(false);
    const bal = await S.usdcBalance(address);
    if (bal === null || bal === -1) {
      setBusy(t.settingUpAccount);
      await S.fundWithFriendbot(address).catch(() => {});
      await S.ensureTrustline(sg);
      await S.requestUsdc(address).catch(() => {});
      setToast({ msg: t.accountReady });
    }
  };
  const takeSession = async () => { try { const m = await API.me(); setMe(m); return m; } catch { return null; } };
  const loginPassword = (u: string, pw: string, mode: "signin" | "signup") => run(mode === "signup" ? t.creatingAccount : t.signingIn, async () => { const r = await API.loginPassword(u, pw, mode); await takeSession(); await readyEmbedded(r.address); });
  const loginGoogle = (credential: string) => run(t.signingIn, async () => {
    const r: any = await API.loginGoogle(credential);
    const me = await takeSession();
    await readyEmbedded(r.address);
    if (me && !me.profile) {
      try { sessionStorage.setItem(AFTER_GOOGLE_KEY, "1"); } catch {}
      setAfterGoogle(true);
    }
  });
  const loginPasskey = (create: boolean) => run(t.signingIn, async () => { const w = create ? await PK.createPasskey("CENAME") : await PK.connectPasskey(); setWallet(w); localStorage.removeItem("cename.wallet"); await takeSession(); setEnterOpen(false); });
  const loginKit = () => run(t.openingWallet, async () => { const w = await S.kitSigner(); setWallet(w); await API.loginWallet(w); await takeSession(); setEnterOpen(false); });
  const loginFreighter = () => run(t.openingFreighter, async () => { const w = await S.freighterSigner(); setWallet(w); localStorage.setItem("cename.wallet", "freighter"); await API.loginWallet(w); await takeSession(); setEnterOpen(false); });
  const ctx = { t, lang: prefs.lang, toast, signer, wallet, demo: demoAddrs, role, pickRole, setupDemo, connect, prepare, busy, tick, run, setToast, mine, nameOf, resolve, P, artistName, me: meState, meLoaded, signIn, enterOpen, setEnterOpen: openLogin, signOut };

  return (
    <div className="paper">
      <header className="top">
        <a className="logo" href="/"><CenameMark className="logo-mark" />CENAME</a>
        <nav className={"top-links" + (menuOpen ? " open" : "")} id="menu" aria-label="CENAME">
          <a className={"top-nav" + (market ? " on" : "")} href="/explorar" aria-current={market ? "page" : undefined}>{t.mkNav}</a>
          <a className={"top-nav" + (dir ? " on" : "")} href="/artistas" aria-current={dir ? "page" : undefined}>{t.dirNav}</a>
          <a className={"top-nav" + (how ? " on" : "")} href={prefs.lang === "en" ? "/how-it-works" : "/como-funciona"} aria-current={how ? "page" : undefined}>{t.howNav}</a>
          <a className={"top-nav" + (blog ? " on" : "")} href="/blog" aria-current={blog ? "page" : undefined}>{t.blogNav}</a>
          {!meState.session && !signer && <button type="button" className="top-nav top-login-m" disabled={!!busy} onClick={() => { setMenuOpen(false); openLogin(true); }}>{t.login}</button>}
        </nav>
        <div className="top-actions">
          <Controls {...ctx} prefs={prefs} signOut={signOut} leaveDemo={() => { localStorage.removeItem("cename.demo"); setDemo(null); }} switchAccount={() => { signOut(); localStorage.removeItem("cename.demo"); setDemo(null); openLogin(true); }} />
          <a className="btn ink top-cta" href={market ? "/explorar?ver=todo" : "/explorar"}><span className="long">{t.navCommission}</span><span className="short">{t.navCommissionShort}</span><span aria-hidden>→</span></a>
          <button type="button" className="menu-toggle" aria-controls="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? t.closeLc : t.menuLabel}</button>
        </div>
      </header>
      {enterOpen && !meState.session && <LoginModal {...ctx} toast={toast} clearToast={() => setToast(null)} loginPassword={loginPassword} loginGoogle={loginGoogle} loginFreighter={loginFreighter} loginKit={loginKit} loginPasskey={loginPasskey} onClose={() => setEnterOpen(false)} />}
      {afterGoogle && meState.session && !meState.profile && <AfterLogin t={t} onCreate={() => { try { sessionStorage.removeItem(AFTER_GOOGLE_KEY); } catch {} setAfterGoogle(false); location.href = "/crear"; }} onExplore={() => { try { sessionStorage.removeItem(AFTER_GOOGLE_KEY); } catch {} setAfterGoogle(false); restoreReturn(); }} />}
      {toast && !(toast.err && !landing && (sub.page === "encargar" || sub.page === "encargo")) && (
        <div className={`note ${toast.err ? "err" : ""}`} role="status">
          <span>{toast.msg}</span>
          {toast.hash && <a href={txLink(toast.hash)} target="_blank" rel="noreferrer">{t.seeExpert}</a>}
          <button className="x" onClick={() => setToast(null)} aria-label={t.close}>×</button>
        </div>
      )}
      {busy && <div className="note busy busy-global" role="status"><span className="dots" />{busy}</div>}
      <main>
        {how ? <HowItWorks lang={ctx.lang} /> : landing && rootCert && sub.page === "cert" ? <Cert id={sub.id} {...ctx} /> : landing ? <Landing {...ctx} /> : blog ? <BlogRoute {...ctx} /> : market ? <Market t={t} lang={ctx.lang} /> : dir ? <Directory {...ctx} /> : terms ? <Legal t={t} /> : info === "about" ? <About t={t} /> : info === "disputes" ? <Disputes t={t} /> : info === "settings" ? <Settings {...ctx} /> : info === "funds" ? <Funds {...ctx} /> : info === "dnda" ? <DndaManual t={t} /> : info === "token" ? <Tokenization t={t} /> : info === "mine" ? <Mine {...ctx} /> : create ? <Create {...ctx} /> : !P.artist ? (
          <section className="sheet"><p className="mono">{P.loading ? t.loading : t.notFoundProfile}</p>{!P.loading && <a href="/">{t.back}</a>}</section>
        ) : (<>
          {sub.page === "perfil" && <Profile {...ctx} />}
          {sub.page === "encargar" && <Letter typeId={sub.type} {...ctx} />}
          {sub.page === "encargo" && <Ticket id={sub.id} {...ctx} />}
          {sub.page === "cert" && <Cert id={sub.id} {...ctx} />}
          {sub.page === "artista" && <Editor {...ctx} />}
        </>)}
      </main>
      <NewsletterPrompt t={t} lang={prefs.lang} signedIn={Boolean(meState.session)} loginOpen={enterOpen || afterGoogle} />
      <footer className="foot">
        <NewsletterForm t={t} lang={prefs.lang} />
        <p className="foot-contact">
          <span>{t.contactLabel}</span>
          <a href={CAL_URL} target="_blank" rel="noopener noreferrer" data-testid="footer-call">{t.nlCall} ↗</a>
          <a href="mailto:info@cename.com.ar" data-testid="footer-email">info@cename.com.ar</a>
          <SocialLinks t={t} hideEmail />
          <RateLine />
          <div className="foot-prefs">
            <div className="foot-pref" role="group" aria-label={t.langLabel}>
              <button type="button" aria-pressed={prefs.lang === "es"} onClick={() => prefs.setLang("es")}>ES</button>
              <span aria-hidden>/</span>
              <button type="button" aria-pressed={prefs.lang === "en"} onClick={() => prefs.setLang("en")}>EN</button>
            </div>
            <div className="foot-pref" role="group" aria-label={t.themeLabel}>
              <button type="button" aria-pressed={prefs.theme === "light"} onClick={() => prefs.setTheme("light")}>{t.light}</button>
              <span aria-hidden>/</span>
              <button type="button" aria-pressed={prefs.theme === "dark"} onClick={() => prefs.setTheme("dark")}>{t.dark}</button>
            </div>
          </div>
        </p>
        <div className="foot-line">
          <nav className="foot-info" aria-label={t.footProject}>
            <a href="/sobre">{t.aboutLink}</a>
            <a href="/artistas">{t.dirNav}</a>
            <a href="/crear">{t.createProfile}</a>
            <a href="/mis-encargos">{t.myCommissions}</a>
            <a href="/blog">{t.blogNav}</a>
            <a href="/legal">Legal</a>
            <a href="https://github.com/luloxi/cename" target="_blank" rel="noreferrer">{t.code} ↗</a>
          </nav>
        </div>
        <p className="foot-word" aria-hidden="true">CENAME</p>
      </footer>
    </div>
  );
}

const FlagAR = () => (<svg viewBox="0 0 16 16" aria-hidden><rect width="16" height="16" fill="#74ACDF" /><rect y="5.2" width="16" height="5.6" fill="#fff" /><circle cx="8" cy="8" r="1.55" fill="#F6B40E" /><circle cx="8" cy="8" r=".85" fill="#DB7A00" /></svg>);
const FlagUS = () => (<svg viewBox="0 0 16 16" aria-hidden><rect width="16" height="16" fill="#fff" />{[0, 2.46, 4.92, 7.38, 9.85, 12.31, 14.77].map((y) => <rect key={y} y={y} width="16" height="1.23" fill="#B22234" />)}<rect width="7.2" height="7.6" fill="#3C3B6E" /><g fill="#fff">{[[1.4, 1.4], [3.6, 1.4], [5.8, 1.4], [2.5, 2.8], [4.7, 2.8], [1.4, 4.2], [3.6, 4.2], [5.8, 4.2], [2.5, 5.6], [4.7, 5.6]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r=".45" />)}</g></svg>);

function InboxBell({ t, me, tick }: any) {
  const [open, setOpen] = useState(false);
  const [box, setBox] = useState<API.Inbox | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const load = () => API.getInbox().then(setBox).catch(() => setBox(null));
  useEffect(() => { if (me.session?.address) load(); else setBox(null); }, [me.session?.address, tick]);
  useEffect(() => {
    if (!me.session?.address) return;
    const i = setInterval(load, 25000);
    return () => clearInterval(i);
  }, [me.session?.address]);
  useEffect(() => {
    if (!open) return;
    const d = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", d); document.addEventListener("keydown", k);
    return () => { document.removeEventListener("pointerdown", d); document.removeEventListener("keydown", k); };
  }, [open]);
  if (!me.session?.address) return null;
  const unread = box?.unread || 0;
  return (
    <div className="bell" ref={ref}>
      <button type="button" className="bell-btn" aria-label={t.notifBell} aria-expanded={open} onClick={() => setOpen((o: boolean) => !o)}>
        <svg viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M15 17h5l-1.4-1.4A2 2 0 0 1 18 14.2V11a6 6 0 1 0-12 0v3.2c0 .5-.2 1-.6 1.4L4 17h5" />
          <path d="M9.5 17a2.5 2.5 0 0 0 5 0" />
        </svg>
        {unread > 0 && <span className="bell-count">{unread > 9 ? "9+" : unread}</span>}
      </button>
      {open && (
        <div className="bell-list" role="menu">
          {!box?.items.length && <p className="small">{t.notifEmpty}</p>}
          {box?.items.map((it) => (
            <a key={it.id} role="menuitem" className={`bell-item${it.read ? "" : " unread"}`} href={it.href} onClick={() => { API.readInbox({ id: it.id }).then(setBox).catch(() => {}); setOpen(false); }}>
              <b>{(t.notifKind && t.notifKind[it.kind]) || it.kind}</b>
              <span>{it.title}</span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

function Controls({ t, prefs, me, signer, signOut, busy, setEnterOpen, demo, wallet, role, pickRole, P, artistName, prepare, tick, leaveDemo, switchAccount }: any) {
  const [open, setOpen] = useState(false);
  const [bal, setBal] = useState<number | null | undefined>(undefined);
  useEffect(() => { setBal(undefined); if (signer && open) S.usdcBalance(signer.address).then(setBal); }, [signer?.address, tick, open]);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const d = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", d); document.addEventListener("keydown", k);
    return () => { document.removeEventListener("pointerdown", d); document.removeEventListener("keydown", k); };
  }, [open]);
  const sess = me.session;
  const who = selfName(me, signer, demo ? (role === "artist" ? artistName : "") : "");
  const initial = (who || "·").charAt(0).toUpperCase();
  return (
    <aside className="cp">
      <div className="cp-lang" role="group" aria-label={t.langLabel}>
        <span className="cp-label">{t.langLabel}</span>
        <div className="cp-row">
          {([["es", "Español", FlagAR], ["en", "English", FlagUS]] as const).map(([code, label, F]) => (
            <button key={code} type="button" aria-pressed={prefs.lang === code} aria-label={label} title={label} className={`cp-btn${prefs.lang === code ? " on" : ""}`} onClick={() => prefs.setLang(code)}><span className="cp-chip"><F /></span></button>
          ))}
        </div>
      </div>
      <div className="cp-theme" role="group" aria-label={t.themeLabel}>
        <span className="cp-label">{t.themeLabel}</span>
        <div className="cp-row">
          <button type="button" aria-pressed={prefs.theme === "dark"} aria-label={t.dark} title={t.dark} className={`cp-btn${prefs.theme === "dark" ? " on" : ""}`} onClick={() => prefs.setTheme("dark")}><span className="cp-chip sw-dark" /></button>
          <button type="button" aria-pressed={prefs.theme === "light"} aria-label={t.light} title={t.light} className={`cp-btn${prefs.theme === "light" ? " on" : ""}`} onClick={() => prefs.setTheme("light")}><span className="cp-chip sw-light" /></button>
        </div>
      </div>
      <InboxBell t={t} me={me} tick={tick} />
      {sess || signer ? (
        <div className="pm" ref={ref}>
          <button type="button" className="pm-avatar" aria-label={t.account} title={t.account} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
            {me.profile?.avatar ? <SafeImg src={me.profile.avatar} alt="" width={36} height={36} fallback={<span aria-hidden>{initial}</span>} /> : <span aria-hidden>{initial}</span>}
          </button>
          {open && (
            <div className="pm-menu" role="menu" onClick={(e) => { if ((e.target as HTMLElement).closest("a,button")) setOpen(false); }}>
              <p className="pm-who">{who}</p>
              {me.profile ? (<>
                <a role="menuitem" className="pm-item" href={`/@${me.profile.slug}`}>{t.myProfile}</a>
                <a role="menuitem" className="pm-item" href={`/@${me.profile.slug}#/artista`}>{t.editProfile}</a>
              </>) : <a role="menuitem" className="pm-item" href="/crear">{t.createProfile}</a>}
              <a role="menuitem" className="pm-item" href="/mis-encargos">{t.myCommissions}</a>
              <a role="menuitem" className="pm-item" href="/fondos">{t.fundsTitle}</a>
              {signer && <div className="pm-bal"><span>{t.balanceLabel} <b>{bal === undefined ? "…" : bal === null || bal === -1 ? t.noUsdc : money(bal)}</b></span><a className="small" href="/fondos">{t.balDetailFunds}</a></div>}
              {signer && <button role="menuitem" className="pm-item faucet" disabled={!!busy} onClick={prepare}>{t.addTestFunds}</button>}
              <a role="menuitem" className="pm-item" href="/configuracion#dinero">{t.withdrawBank}</a>
              <a role="menuitem" className="pm-item" href="/configuracion">{t.settings}</a>
              <button role="menuitem" className="pm-item" onClick={switchAccount}>{t.switchAccount}</button>
              <button role="menuitem" className="pm-item" onClick={() => { if (sess) signOut(); if (demo) leaveDemo(); }}>{t.logout}</button>
            </div>
          )}
        </div>
      ) : (
        <button className="cp-login" disabled={!!busy} onClick={() => setEnterOpen(true)}>{t.login}</button>
      )}
    </aside>
  );
}

let LOCALE = "es-AR";
const pctFmt = (n: number, en: boolean) => n.toLocaleString(en ? "en-US" : "es-AR", { maximumFractionDigits: 2 }) + "%";
const copyOf = (a: Artist, t: T) => (k: CopyKey) => a.copy?.[k]?.trim() || t.pcopy[k];
const fmt = (n: number) => n.toLocaleString(LOCALE, { maximumFractionDigits: 2 });
const money = (n: number) => (LOCALE === "en-US" ? `$${fmt(n)}` : `US$ ${fmt(n)}`);
const usd = (u: bigint | number) => money(S.fromUnits(u));
const fecha = (d: Date) => d.toLocaleDateString(LOCALE, { day: "numeric", month: "long", year: "numeric" });
const hora = (d: Date) => d.toLocaleString(LOCALE, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

function Profile(ctx: any) {
  const { t, lang, P, mine, tick, signer, nameOf, artistName } = ctx;
  LOCALE = lang === "en" ? "en-US" : "es-AR";
  const base: Artist = P.artist;
  const collector = base.kind === "collector";
  const [owned, setOwned] = useState<Artist["works"]>([]);
  useEffect(() => {
    if (!collector || !base.address) { setOwned([]); return; }
    let gone = false;
    (async () => {
      const ids = await escrow.recentIds(30).catch(() => [] as number[]);
      const all = await Promise.all(ids.map((i) => escrow.get(i).catch(() => null)));
      const found: Artist["works"] = [];
      for (const c of all) {
        if (!c || c.collector !== base.address || c.status !== 6 || !c.work_url) continue;
        found.push({ src: c.work_url, title: String(c.title || "").split(" · ")[0] || String(c.title || ""), certified: true });
      }
      if (!gone) setOwned(found);
    })();
    return () => { gone = true; };
  }, [base.address, collector, tick]);
  const a: Artist = useMemo(() => ({ ...base, works: [...base.works, ...owned.filter((w) => !base.works.some((x) => x.src === w.src))] }), [base, owned]);
  const cp = copyOf(a, t);
  const [zoom, setZoom] = useState<number | null>(null);
  const currentTab = (): ProfileTab => {
    const route = parseProfileRoute(location.pathname);
    if (route && route.tab !== "profile") return route.tab;
    return location.hash === "#encargar" ? "commissions" : "profile";
  };
  const [tab, setTab] = useState<ProfileTab>(currentTab);
  useEffect(() => {
    const sync = () => setTab(currentTab());
    addEventListener("popstate", sync); addEventListener("hashchange", sync);
    return () => { removeEventListener("popstate", sync); removeEventListener("hashchange", sync); };
  }, []);
  useEffect(() => {
    const route = parseProfileRoute(location.pathname);
    if (!route || route.tab === "profile") return;
    const next = profilePath(route.slug, route.tab, lang);
    if (location.pathname.replace(/\/$/, "") !== next) history.replaceState(history.state, "", next + location.search + location.hash);
  }, [lang, tab]);
  useEffect(() => {
    const title = tab === "profile" ? `${a.name} · CENAME` : `${profileTabLabel(tab, lang)} · ${a.name} · CENAME`;
    document.title = title;
    const url = `${location.origin}${profilePath(a.slug, tab, lang)}`;
    for (const [selector, value] of [['meta[property="og:title"]', title], ['meta[name="twitter:title"]', title], ['meta[property="og:url"]', url]]) document.querySelector(selector)?.setAttribute("content", value);
  }, [a.name, a.slug, tab, lang]);
  useEffect(() => {
    if (location.hash !== "#contacto") return;
    const go = () => document.getElementById("contacto")?.scrollIntoView({ behavior: "smooth", block: "start" });
    go(); const t = setTimeout(go, 50); return () => clearTimeout(t);
  }, [a.slug]);
  useEffect(() => {
    if (zoom === null) return;
    document.documentElement.classList.add("lb-open");
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setZoom(null); if (e.key === "ArrowRight") setZoom((z) => (z! + 1) % a.works.length); if (e.key === "ArrowLeft") setZoom((z) => (z! - 1 + a.works.length) % a.works.length); };
    addEventListener("keydown", k); return () => { removeEventListener("keydown", k); document.documentElement.classList.remove("lb-open"); };
  }, [zoom]);
  const canDonate = !collector && !!a.donation?.enabled;
  const tabs: ProfileTab[] = ["profile", "commissions", ...(canDonate ? ["donate" as const] : [])];
  const tabHref = (id: ProfileTab) => profilePath(a.slug, id, lang);
  const selectTab = (e: React.MouseEvent<HTMLAnchorElement>, id: ProfileTab) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const next = tabHref(id) + location.search;
    if (location.pathname + location.search + location.hash !== next) history.pushState(null, "", next);
    setTab(id);
    ctx.setToast?.(null);
    scrollTop();
  };
  const nav = !collector && (
    <nav className="profile-tabs" aria-label={a.name}>
      {tabs.map((id) => <a key={id} href={tabHref(id) + location.search} aria-current={tab === id ? "page" : undefined} onClick={(e) => selectTab(e, id)}>{profileTabLabel(id, lang)}</a>)}
    </nav>
  );
  if (tab !== "profile" && !collector) return (
    <>
      {nav}
      <div className="profile-section-head">
        <a className="profile-section-artist" href={tabHref("profile") + location.search} onClick={(e) => selectTab(e, "profile")}>
          {a.avatar ? <SafeImg src={a.avatar} alt="" width={48} height={48} fallback={<span className="profile-section-initial" aria-hidden>{a.name.charAt(0)}</span>} /> : <span className="profile-section-initial" aria-hidden>{a.name.charAt(0)}</span>}
          <h1>{a.name}</h1>
        </a>
        <ShareButton key={tab} t={t} name={a.name} url={`${location.origin}${tabHref(tab)}`} />
      </div>
      <div className="profile-section" data-testid={`profile-${tab}`}>
        {tab === "commissions" ? (a.types.length > 0 ?
<section className="block" id="encargar">
        <h2 className="h">{cp("commissionTitle")}</h2>
        <div className="types">
          {a.types.map((ty: CommissionType) => (
            <a key={ty.id} className={`type ${ty.color}`} href={`#/encargar/${ty.id}`}>
              {ty.img ? <SafeImg className="type-photo" src={ty.img} alt="" loading="lazy" /> : null}
              <div className="type-body">
                <span className="label">{ty.medium}</span>
                <h3>{ty.name}</h3>
                <p>{ty.blurb}</p>
                <dl className="terms">
                  <div><dt>{t.value}</dt><dd><Price offer={ty} lang={t === DICTS.en ? "en" : "es"} /></dd></div>
                  <div><dt>{t.payment}</dt><dd>{t.in4} <CenameMark className="seal-mark" /></dd></div>
                  <div><dt>{t.delivery}</dt><dd>{t.days(ty.deliveryDays)}</dd></div>
                </dl>
                <span className="go">{t.commissionCta}</span>
              </div>
            </a>
          ))}
        </div>
      </section>
        : <p>{lang === "en" ? "No commissions available." : "No hay encargos disponibles."}</p>)
        : canDonate ? <Donate {...ctx} />
        : <p>{lang === "en" ? "Donations are not available." : "Las donaciones no están disponibles."}</p>}
      </div>
    </>
  );
  return (
    <>
      {nav}
      <section className="hero">
        <div className="sun" aria-hidden /><div className="band" aria-hidden /><div className="star" aria-hidden>★</div>
        <div className="hero-in">
          {a.avatar ? <SafeImg className="avatar" src={a.avatar} alt={a.name} width={168} height={168} fallback={<span className="avatar initial" aria-hidden>{a.name.charAt(0)}</span>} /> : <span className="avatar initial" aria-hidden>{a.name.charAt(0)}</span>}
          <div>
            {(base as API.ProfileView).isDemo && <div><ExampleTag lang={lang} /></div>}
            <h1>{a.name}</h1>
            <p className="sub">{[a.tagline, a.place].filter(Boolean).join(" · ")}</p>
          </div>
        </div>
        <div className="hero-actions"><FollowButton {...ctx} slug={a.slug} /><ShareButton t={t} name={a.name} url={`${location.origin}/@${a.slug}`} /></div>
        {(a.bio || a.awards.length > 0) && <div className="hero-about">
          <h2 className="h">{cp("aboutTitle")}</h2>
          {a.bio && <p className="bio">{a.bio}</p>}
          {a.awards.length > 0 && <ul className="awards">{a.awards.map((w) => <li key={w}>✦ {w}</li>)}</ul>}
        </div>}
      </section>

      <section className="block linkhub" id="contacto" aria-label="Links" hidden={!a.portfolio && a.links.length === 0}>
        {a.portfolio && (
          <a className="biglink portfolio" href={a.portfolio.url} target="_blank" rel="noreferrer">
            <span className="label">{t.portfolio}</span>
            <b>{a.portfolio.url.replace(/^https?:\/\//, "").replace(/\/$/, "")}</b>
            {a.portfolio.note && <span className="small">{a.portfolio.note}</span>}
            <span className="arrow" aria-hidden>↗</span>
          </a>
        )}
        {a.links.length > 0 && <ul className="linklist">
          {a.links.map((l) => <li key={l.url}><a className="biglink" href={l.url} target="_blank" rel="noreferrer"><b>{l.label}</b><span className="small">{l.handle}</span><span className="arrow" aria-hidden>↗</span></a></li>)}
        </ul>}
      </section>

      {a.works.length > 0 && <section className="block">
        <h2 className="h">{collector ? (a.copy?.featuredTitle?.trim() || t.collectionTitle) : cp("featuredTitle")}</h2>
        <div className="gallery">
          {a.works.map((w, i) => (
            <button key={w.src + i} className="work gallery-work" onClick={() => setZoom(i)} aria-label={t.see(w.title)}>
              <SafeImg src={w.src} alt={w.title} loading="lazy" />
              <span className="cap">{w.title}{w.certified && <span className="seal-tag">{t.certifiedTag}</span>}</span>
            </button>
          ))}
        </div>
      </section>}

      <PastCommissions t={t} lang={lang} slug={a.slug} artistAddress={a.address} signer={signer} tick={tick} />


      {signer && <Letters mine={mine} tick={tick} nameOf={nameOf} t={t} artistName={artistName} artistSlug={base.slug} artistAddress={base.address} />}

      {zoom !== null && (
        <div className="lightbox" onClick={() => setZoom(null)} role="dialog" aria-label={a.works[zoom].title}>
          <figure onClick={(e) => e.stopPropagation()}>
            <ZoomImg key={zoom} src={fullSrc(a.works[zoom].src)} alt={a.works[zoom].title} />
            <figcaption><b>{a.works[zoom].title}</b>{a.works[zoom].detail && <span>{a.works[zoom].detail}</span>}</figcaption>
            <div className="lb-nav">
              <button className="chip" onClick={() => setZoom((zoom - 1 + a.works.length) % a.works.length)}>{t.prev}</button>
              <button className="chip" onClick={() => setZoom(null)}>{t.closeLc}</button>
              <button className="chip" onClick={() => setZoom((zoom + 1) % a.works.length)}>{t.next}</button>
            </div>
          </figure>
        </div>
      )}
    </>
  );
}

const FULL = new Set(["conejitos-piedra-espada", "conejo-mago", "conejos-dorados", "conejos-rojos", "dos-monedas", "la-boca-de-noche", "manos-conejo", "manos-sol", "proof-of-work", "rosa", "trebol-conejos"]);
function fullSrc(src: string) {
  const m = /^\/katho\/([a-z0-9-]+)\.webp$/.exec(src);
  return m && FULL.has(m[1]) ? `/katho/full/${m[1]}.webp` : src;
}

function ZoomImg({ src, alt }: { src: string; alt: string }) {
  const stage = useRef<HTMLDivElement>(null);
  const img = useRef<HTMLImageElement>(null);
  const v = useRef({ s: 1, x: 0, y: 0 });
  const [, force] = useState(0);
  const ptrs = useRef(new Map<number, { x: number; y: number }>());
  const g = useRef({ moved: false, lastTap: 0, pinch: 0, sx: 0, sy: 0 });
  const MAX = 6;
  const clamp = (s: number, x: number, y: number) => {
    const st = stage.current!.getBoundingClientRect(), im = img.current!;
    const fit = Math.min(st.width / (im.naturalWidth || st.width), st.height / (im.naturalHeight || st.height));
    const w = (im.naturalWidth || st.width) * fit * s, h = (im.naturalHeight || st.height) * fit * s;
    const mx = Math.max(0, (w - st.width) / 2), my = Math.max(0, (h - st.height) / 2);
    return { s, x: Math.min(mx, Math.max(-mx, x)), y: Math.min(my, Math.max(-my, y)) };
  };
  const set = (n: { s: number; x: number; y: number }) => { v.current = clamp(n.s, n.x, n.y); force((k) => k + 1); };
  const zoomAt = (s2: number, cx: number, cy: number) => {
    const st = stage.current!.getBoundingClientRect();
    const px = cx - (st.left + st.width / 2), py = cy - (st.top + st.height / 2);
    const { s, x, y } = v.current; s2 = Math.min(MAX, Math.max(1, s2));
    if (s2 === 1) return set({ s: 1, x: 0, y: 0 });
    set({ s: s2, x: px - (px - x) * (s2 / s), y: py - (py - y) * (s2 / s) });
  };
  useEffect(() => {
    const el = stage.current!;
    const wheel = (e: WheelEvent) => { e.preventDefault(); zoomAt(v.current.s * Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY); };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);
  const down = (e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    g.current.moved = false; g.current.sx = e.clientX; g.current.sy = e.clientY;
    if (ptrs.current.size === 2) { const [p, q] = [...ptrs.current.values()]; g.current.pinch = Math.hypot(p.x - q.x, p.y - q.y); }
  };
  const move = (e: React.PointerEvent) => {
    const prev = ptrs.current.get(e.pointerId); if (!prev) return;
    const cur = { x: e.clientX, y: e.clientY };
    if (Math.hypot(cur.x - g.current.sx, cur.y - g.current.sy) > 6) g.current.moved = true;
    ptrs.current.set(e.pointerId, cur);
    if (ptrs.current.size === 2) {
      const [p, q] = [...ptrs.current.values()]; const d = Math.hypot(p.x - q.x, p.y - q.y);
      if (g.current.pinch) zoomAt(v.current.s * (d / g.current.pinch), (p.x + q.x) / 2, (p.y + q.y) / 2);
      g.current.pinch = d; g.current.moved = true;
    } else if (v.current.s > 1) set({ ...v.current, x: v.current.x + cur.x - prev.x, y: v.current.y + cur.y - prev.y });
  };
  const up = (e: React.PointerEvent) => {
    ptrs.current.delete(e.pointerId);
    if (ptrs.current.size < 2) g.current.pinch = 0;
    if (g.current.moved || ptrs.current.size) return;
    const toggle = () => v.current.s > 1 ? set({ s: 1, x: 0, y: 0 }) : zoomAt(2.5, e.clientX, e.clientY);
    if (e.pointerType === "mouse") return toggle();
    const now = Date.now();
    if (now - g.current.lastTap < 320) { g.current.lastTap = 0; toggle(); } else g.current.lastTap = now;
  };
  const { s, x, y } = v.current;
  return (
    <div ref={stage} className={"zoom-stage" + (s > 1 ? " zoomed" : "")} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} data-scale={s.toFixed(2)}>
      <SafeImg ref={img} src={src} alt={alt} draggable={false} style={{ transform: `translate(${x}px, ${y}px) scale(${s})` }} />
    </div>
  );
}

function Donate({ t, P, signer, run, setToast, busy, setupDemo, connect, artistName, setEnterOpen }: any) {
  const a: Artist = P.artist;
  const [free, setFree] = useState("");
  const [board, setBoard] = useState<API.Donor[] | null>(null);
  useEffect(() => {
    let off = false;
    API.donations(a.slug).then((r) => { if (!off) setBoard(r.donors); }).catch(() => { if (!off) setBoard([]); });
    return () => { off = true; };
  }, [a.slug]);
  const give = (amount: number) => {
    if (!(amount > 0) || amount > 50) return setToast({ msg: t.pickAmount, err: true });
    if (signer.address === a.address) return setToast({ msg: t.ownAccount, err: true });
    run(t.sendingDonation, async () => {
      const h = await S.donate(signer, a.address, amount);
      setToast({ msg: t.thanks(fmt(amount), artistName), hash: h });
      setFree("");
      try { await API.recordDonation(h); } catch {}
      try { setBoard((await API.donations(a.slug)).donors); } catch {}
    });
  };
  return (
    <section className="block">
      <div className="sheet donate">
        <p className="label">{t.supportArt}</p>
        <h2 className="h">{copyOf(P.artist, t)("donateTitle")}</h2>
        <p>{copyOf(P.artist, t)("donateText")}</p>
        {signer ? (
          <div className="donate-row">
            <button className="btn ink" disabled={!!busy} onClick={() => give(+a.donation.suggestedUsdc)}>{t.donate(fmt(+a.donation.suggestedUsdc))}</button>
            <form className="free" onSubmit={(e) => { e.preventDefault(); give(Number(free.replace(",", "."))); }}>
              <label className="sr" htmlFor="free">{t.otherAmount}</label>
              <input id="free" inputMode="decimal" placeholder={t.otherAmount} value={free} onChange={(e) => setFree(e.target.value)} />
              <button className="btn" disabled={!!busy || !free}>{t.donateBtn}</button>
            </form>
          </div>
        ) : (
          <div className="enter">
            <button className="btn ink" disabled={!!busy} onClick={() => setEnterOpen(true)}>{t.login}</button>
          </div>
        )}
        {board && (
          <div className="donate-board">
            <h3>{t.boardTitle}</h3>
            {board.length === 0 ? <p className="small">{t.boardEmpty}</p> : (
              <ol>
                {board.map((d) => {
                  const href = d.slug ? `/@${d.slug}` : txLink(d.hash);
                  const label = d.name || (d.slug ? `@${d.slug}` : short(d.address));
                  return (
                    <li key={d.hash} className={d.rank <= 3 ? `r${d.rank}` : undefined}>
                      <a href={href} target={d.slug ? undefined : "_blank"} rel={d.slug ? undefined : "noreferrer"}>
                        <span className="rank mono">{d.rank}</span>
                        <span className="name">{label}</span>
                        <span className="amt">{money(d.amount)}</span>
                      </a>
                    </li>
                  );
                })}
              </ol>
            )}
            <p className="small hint">{t.boardHint}</p>
          </div>
        )}
      </div>
    </section>
  );
}

function Letters({ mine, tick, nameOf, t, artistName, artistSlug, artistAddress }: any) {
  const [items, setItems] = useState<S.Commission[] | null>(null);
  useEffect(() => {
    let off = false;
    (async () => {
      const ids = await escrow.recentIds(30);
      const res = await Promise.all(ids.map((i) => escrow.get(i).catch(() => null)));
      if (!off) setItems((res.filter(Boolean) as S.Commission[]).filter((c) => mine.includes(c.collector) || mine.includes(c.artist)));
    })().catch(() => setItems([]));
    return () => { off = true; };
  }, [tick, mine.join()]);
  if (!items || items.length === 0) return null;
  return (
    <section className="block">
      <h2 className="h">{t.yourCommissions}</h2>
      <ul className="envelopes">
        {items.map((c) => (
          <li key={c.id}><a href={`#/encargo/${c.id}`}>
            <span className="mono small">N.º {pad(c.id)}</span>
            <b>{c.title}</b>
            <span className="small">{t.from} {nameOf(c.collector)} {t.to} {nameOf(c.artist)} · <Price usdc={S.fromUnits(c.total)} lang={t === DICTS.en ? "en" : "es"} /></span>
            <span className={`stamp s${c.status}`}>{commissionStatusLabel(c.status, commissionRole(mine, c), artistHandle(c.artist === artistAddress ? artistSlug : undefined, nameOf(c.artist) === t.aCollector ? artistName : nameOf(c.artist)), t === DICTS.en ? "en" : "es")}</span>
          </a></li>
        ))}
      </ul>
    </section>
  );
}

function ActionError({ toast, busy }: any) {
  const ref = useRef<HTMLDivElement>(null);
  const msg = toast?.err ? toast.msg : "";
  const wait = typeof busy === "string" ? busy : "";
  useEffect(() => { if (msg || wait) ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [msg, wait]);
  if (wait) return <div ref={ref} className="note busy action-busy" role="status" data-testid="action-busy"><span className="dots" />{wait}</div>;
  if (!msg) return null;
  return <div ref={ref} className="note err action-error" role="alert" data-testid="action-error">{msg}</div>;
}

function Letter({ typeId, t, P, signer, demo, run, setToast, toast, busy, setupDemo, connect, artistName, setEnterOpen, me }: any) {
  const a: Artist = P.artist;
  const ty: CommissionType | undefined = (P.published?.types || a.types).find((x: CommissionType) => x.id === typeId);
  const [text, setText] = useState("");
  const [shipping, setShipping] = useState<Shipping>("none");
  const rate = useRate();
  if (!ty) return <section className="sheet"><p>{t.noType}</p><a href="#/">{t.backProfile}</a></section>;
  const priceNow = currentUsdc(ty, rate);
  const pl = t === DICTS.en ? "en" : "es";
  const artistAddr = P.isKatho && demo ? demo.artist : a.address;
  const sign = () => {
    if (!text.trim()) return setToast({ msg: t.writeSomething(artistName), err: true });
    if (signer.address === artistAddr) return setToast({ msg: t.youAreArtist, err: true });
    run(t.signSteps.deploy, async (progress: (next: string) => void) => {
      const quote = await API.priceQuote({ slug: a.slug, typeId: ty.id, artist: artistAddr, collector: signer.address });
      if (validRate(quote.exchangeRate)) setClientRate(quote.exchangeRate);
      if (Math.abs(quote.priceUsdc - priceNow) > 0.0000001) {
        if (!validRate(quote.exchangeRate) || ty.priceCurrency !== "ARS") throw new Error(err("bad_price"));
        throw new Error(pl === "en"
          ? `The price changed to ${formatUsdc(quote.priceUsdc, pl)} USDC. Sign again to confirm.`
          : `El precio cambió a ${formatUsdc(quote.priceUsdc, pl)} USDC. Firmá de nuevo para confirmar.`);
      }
      const r = await escrow.create(signer, {
        artist: artistAddr, title: `${ty.name} · ${ty.medium}`, brief: text.trim(), total: BigInt(quote.total),
        deadlineSecs: DEMO ? 120 : Math.round(ty.deliveryDays * 86400), royaltyBps: quote.royaltyBps,
        slug: a.slug, typeId: ty.id, quoteId: quote.id,
        onStep: (s) => progress(t.signSteps[s] || t.signing),
      });
      addLog(r.value, t.logCreated, r.hash);
      const lang = t === DICTS.en ? "en" : "es";
      const termsText = termsForLetter(renderTerms(a.terms, lang), shipping, t.shipCoordNote);
      const hash = await hashTerms(termsText);
      await API.saveCommissionTerms(Number(r.value), { hash, text: termsText, slug: a.slug, shipping, quoteId: quote.id }, signer);
      API.notifyCommission(Number(r.value));
      setToast({ msg: t.letterSent(artistName), hash: r.hash });
      go(`#/encargo/${r.value}`);
    });
  };
  const en = t === DICTS.en;
  const [accepted, setAccepted] = useState(false);
  const [acceptErr, setAcceptErr] = useState("");
  const img = ty.img || a.works?.[0]?.src || "";
  const termsText = termsForLetter(renderTerms(a.terms, en ? "en" : "es"), shipping, t.shipCoordNote);
  const trySign = () => {
    if (!accepted) { setAcceptErr(t.fxMustAccept); return; }
    setAcceptErr("");
    sign();
  };
  const stageText = [t.fxStage1(artistName), t.fxStage2(artistName), t.fxStage3(artistName), t.fxStage4(artistName)];
  return (
    <>
      <a className="back" href="#/">{t.backTo(artistName)}</a>
      <section className="fx-ficha">
        <figure className="fx-img">{img ? <SafeImg src={img} alt={ty.name} decoding="async" fallback={<span className="ex-none" aria-hidden>{ty.name.charAt(0)}</span>} /> : <span className="ex-none" aria-hidden>{ty.name.charAt(0)}</span>}</figure>
        <div className="fx-info">
          <div className="example-slot">{(P.published as API.ProfileView | null)?.isDemo ? <ExampleTag lang={en ? "en" : "es"} /> : <ExampleLabel lang={en ? "en" : "es"} profile={a.slug} offer={ty.id} />}</div>
          <h1>{ty.name}</h1>
          {ty.medium && <p className="fx-medium">{ty.medium}</p>}
          <p className="fx-price"><Price offer={ty} lang={pl} /></p>
          {ty.blurb && <p className="fx-blurb">{ty.blurb}</p>}
          <dl className="fx-dl">
            <div><dt>{t.fxArtist}</dt><dd><a href="#/">{a.name}</a></dd></div>
            <div><dt>{t.fxDelivery}</dt><dd>{t.fxDeliveryDays(ty.deliveryDays)}</dd></div>
            {isPhysical(ty) && <div><dt>{t.shipH}</dt><dd>{shipping === "coordinate" ? t.shipCoordNote : t.shipNo}</dd></div>}
            <div><dt><Tip t={t} id="roy-tip" label={t.royaltiesFor(artistName)} text={t.royaltyTip} link={["/terminos#regalias", t.royaltyMore]} /></dt><dd>{t.inResales(ty.royaltyPct)}</dd></div>
          </dl>
          <div className="fx-actions"><a className="btn ink" href="#fx-pedido" onClick={(e) => { e.preventDefault(); document.getElementById("fx-pedido")?.scrollIntoView({ block: "start", behavior: "instant" }); document.querySelector<HTMLTextAreaElement>("#fx-pedido textarea")?.focus({ preventScroll: true }); }}>{t.fxCommission} <span aria-hidden>→</span></a></div>
        </div>
      </section>
      <section className="fx-sec">
        <h2>{t.fxStages}</h2>
        <ol className="fx-stages">
          {(["budget", "sketches", "jpg", "finals"] as const).map((k, i) => (
            <li key={k}><div className="fx-num"><span>{String(i + 1).padStart(2, "0")}</span><span>25 % · <Price offer={ty} part={4} lang={pl} /></span></div><h3>{t.fxStageNames[k]}</h3><p>{stageText[i]}</p></li>
          ))}
        </ol>
      </section>
      <section className="fx-sec fx-conds">
        <h2>{t.fxConditions}</h2>
        <dl className="fx-dl">
          <div className="full"><dt>{t.fxPay}</dt><dd>{t.refundNote}</dd></div>
          <div><dt>{t.deliveryIn}</dt><dd>{t.days(ty.deliveryDays)}</dd></div>
          {isPhysical(ty) && <div><dt>{t.shipH}</dt><dd>{shipping === "coordinate" ? t.shipCoordNote : t.shipNo}</dd></div>}
          <div><dt>{t.feeLabel}</dt><dd>{t.feeValue} · <a href="/disputas" target="_blank" rel="noreferrer">{t.disputesLink}</a></dd></div>
        </dl>
        <details className="artist-terms fx-full"><summary>{t.fxSeeFull}</summary><div className="terms-preview-body">{termsText.split(/\n\n+/).map((para, i) => <p key={i}>{para}</p>)}</div></details>
      </section>
      <section className="sheet letter fx-order" id="fx-pedido">
        <h2 className="h">{t.fxYourIdea}</h2>
        <label className="typed">
          <span className="sr">{t.imagine}</span>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={6} maxLength={400} placeholder={t.placeholder} />
        </label>
        {isPhysical(ty) && <ShipChoice t={t} value={shipping} onChange={setShipping} />}
        <div className="ticket fx-summary">
          <dl>
            <div><dt>{t.workValue}</dt><dd><Price offer={ty} lang={pl} /></dd></div>
            {(["budget", "sketches", "jpg", "finals"] as const).map((k) => <div key={k}><dt>{t.fxStageNames[k]}</dt><dd>25% · <Price offer={ty} part={4} lang={pl} /></dd></div>)}
            <div><dt>{t.deliveryIn}</dt><dd>{t.days(ty.deliveryDays)}</dd></div>
          </dl>
          <p className="small">{t.fxTestMoney}</p>
        </div>
        {signer && <ContactEmailField t={t} lang={t === DICTS.en ? "en" : "es"} me={me} compact />}
        <label className="fx-accept"><input type="checkbox" checked={accepted} onChange={(e) => { setAccepted(e.target.checked); if (e.target.checked) setAcceptErr(""); }} /> <span>{t.bySigning} <a href="/terminos" target="_blank" rel="noreferrer">{t.termsLink}</a>.</span></label>
        {signer ? (
          <><button className="btn ink wide" disabled={!!busy} onClick={trySign}>{pl === "en" ? "Sign and hold " : "Firmar y guardar "}{formatUsdc(priceNow, pl)} <UsdcLogo /> USDC</button>
          {acceptErr && <p className="fx-err" role="alert">{acceptErr}</p>}
          <ActionError toast={toast} busy={busy} /></>
        ) : (
          <div className="enter">
            <button className="btn ink" disabled={!!busy} onClick={() => setEnterOpen(true)}>{t.login}</button>
            <ActionError toast={toast} busy={busy} />
          </div>
        )}
      </section>
    </>
  );
}

function useNow() { const [n, setN] = useState(Date.now()); useEffect(() => { const x = setInterval(() => setN(Date.now()), 1000); return () => clearInterval(x); }, []); return n; }
function fmtLeft(t: T, ms: number) { const s = Math.max(0, Math.floor(ms / 1000)); const m = Math.floor(s / 60); if (s >= 86400) { const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600); return `${t.days(d)}${h ? ` ${t === DICTS.en ? "and" : "y"} ${h} h` : ""}`; } return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m}:${String(s % 60).padStart(2, "0")}`; }

const ipfsCid = (u: string) => (u.startsWith("ipfs://") ? u.slice(7).split(/[/?#]/)[0] : "");
const gatewayUrl = (u: string) => "https://gateway.pinata.cloud/ipfs/" + ipfsCid(u);
function useIpfsPreview(u: string) {
  const [p, setP] = useState("");
  useEffect(() => {
    const cid = ipfsCid(u || "");
    setP("");
    if (!cid) return;
    let gone = false;
    API.getIpfsPreview(cid).then((r) => { if (!gone && r?.preview) setP(r.preview); }).catch(() => {});
    return () => { gone = true; };
  }, [u]);
  return p;
}

const isImg = (u: string) => /^(https?:\/\/.+|\/media\/.+|\/katho\/.+)\.(webp|png|jpe?g|gif|avif)(\?.*)?$/i.test(u);
function WorkPreview({ url, alt, label }: { url: string; alt: string; label?: string }) {
  const ipfsView = useIpfsPreview(url);
  if (!url) return null;
  const shown = ipfsCid(url) ? ipfsView : url;
  return (
    <figure className="preview">
      {label && <p className="label">{label}</p>}
      {isImg(shown) && <SafeImg src={shown} alt={alt} loading="lazy" />}
      <figcaption className="small wrap">{ipfsCid(url) ? <a href={gatewayUrl(url)} target="_blank" rel="noreferrer">{url}</a> : /^https?:/.test(url) ? <a href={url} target="_blank" rel="noreferrer">{url}</a> : url}</figcaption>
    </figure>
  );
}

const MILESTONES = [{ k: "budget", paidAt: 1 }, { k: "sketches", paidAt: 3 }, { k: "jpg", paidAt: 4 }, { k: "finals", paidAt: 6 }] as const;

function DeliverForm({ t, busy, label, intro, onSend, run, dnda }: any) {
  const [url, setUrl] = useState("");
  const [hash, setHash] = useState("");
  const [reg, setReg] = useState("");
  const [fileErr, setFileErr] = useState("");
  const onFile = async (e: any) => {
    const f: File | undefined = e.target.files?.[0]; if (!f) return;
    setFileErr("");
    const hex = await S.sha256(await f.arrayBuffer());
    setHash("sha256:" + hex);
    await run(t.uploading, async () => {
      let preview = "";
      if (f.type.startsWith("image/")) { preview = location.origin + (await API.upload(f)); setUrl(preview); }
      try {
        const saved = await API.uploadOriginal(f, hex, preview);
        setHash("sha256:" + saved.sha256);
        if (!preview) setUrl(location.origin + saved.url);
      } catch (e: any) {
        setFileErr(e?.message || String(e));
        throw e;
      }
    }).catch(() => {});
  };
  return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); onSend(url.trim(), hash, reg.trim()); }}>
      <p>{intro}</p>
      <label>{t.workLink}<input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" required /></label>
      <label className="file">{t.fileOpt}<input type="file" accept="image/*,application/pdf,application/zip" onChange={onFile} /></label>
      {fileErr && <p className="small bad" role="alert">{fileErr}</p>}
      {hash && (
        <details className="tech-details">
          <summary>{t.fileFingerprintOk}</summary>
          <p className="mono small wrap">{hash}</p>
        </details>
      )}
      {dnda && <div className="dnda">
        <p className="label">{t.dndaTitle}</p>
        <p className="small">{t.dndaText} <a href="/manual-dnda" target="_blank" rel="noreferrer">{t.dndaManualLink}</a> · <a href="/tokenizacion" target="_blank" rel="noreferrer">{t.tokenLink}</a></p>
        <label>{t.dndaField}<input value={reg} onChange={(e) => setReg(e.target.value)} placeholder="EX-2026-12345678-APN-DNDA#MJ" maxLength={80} /></label>
      </div>}
      <button className="btn ink wide" disabled={!!busy}>{label}</button>
    </form>
  );
}

function Ticket({ id, t, signer, run, setToast, toast, tick, busy, demo, nameOf, resolve, artistName, P }: any) {
  const [c, setC] = useState<S.Commission | null | undefined>(undefined);
  const [snap, setSnap] = useState<API.TermsSnap | null>(null);
  const [artistAvatar, setArtistAvatar] = useState("");
  const [artistSlug, setArtistSlug] = useState<string | undefined>(undefined);
  const now = useNow();
  useEffect(() => { escrow.get(id).then((x) => { setC(x); resolve(x.artist); }).catch(() => setC(null)); }, [id, tick]);
  useEffect(() => { API.getCommissionTerms(id).then((v) => setSnap(v)).catch(() => setSnap(null)); }, [id, tick]);
  useEffect(() => {
    if (!c?.artist) return;
    let cancel = false;
    API.byAddress(c.artist).then(async (r) => {
      if (!r?.slug) return;
      if (!cancel) setArtistSlug(r.slug);
      const p = await API.getProfile(r.slug).catch(() => null);
      if (!cancel) setArtistAvatar(p?.avatar || "");
    }).catch(() => {});
    return () => { cancel = true; };
  }, [c?.artist]);
  if (c === undefined) return <section className="sheet"><p className="mono">{t.loading}</p></section>;
  if (c === null) return <section className="sheet"><p>{t.notFoundCommission(pad(id))}</p><a href="#/">{t.back}</a></section>;
  const cp = (u: bigint) => <Price usdc={S.fromUnits(u)} lang={t === DICTS.en ? "en" : "es"} />;
  const me = signer?.address;
  const isArtist = me === c.artist, isCollector = me === c.collector;
  const left = (Number(c.deadline) + 10) * 1000 - now;
  const expired = left <= 0;
  const inEscrow = c.total - c.released - c.refunded;
  const quarter = c.total / 4n;
  const logs = getLogs(id);
  const aName = nameOf(c.artist);
  const st = c.status;
  const open = st <= 4;
  const step = (label: string, fn: () => Promise<{ hash: string }>, ok: string, ev?: API.InboxKind) => run(label, async () => {
    const r = await fn(); addLog(id, ok, r.hash); setToast({ msg: ok, hash: r.hash });
    if (!ev) return;
    try {
      const m = await API.me();
      if (m.session?.address !== signer.address) await API.loginWallet(signer);
      await API.notifyEvent(id, ev);
    } catch {}
  });
  const next = st === 7 || st === 6 ? null : open && expired ? "collector" : st === 2 || st === 5 ? "collector" : "artist";
  const nudge = demo && next && ((next === "artist" && !isArtist && demo.artist === c.artist) || (next === "collector" && !isCollector && demo.collector === c.collector));
  const created = new Date(Number(c.created_at) * 1000);
  const en = t === DICTS.en;
  const artist = P?.artist;
  const shownArtist = aName === t.aCollector && artist?.name ? (artist.name.split(/[\s·]/)[0] === "Kathonejo" ? "Katho" : artist.name) : aName;
  const avatar = artistAvatar || (artist && (artist.address === c.artist || (P?.isKatho && c.artist === KATHO.address) || shownArtist === artistName) ? artist.avatar : "");
  const piece = String(c.title || "").split(" · ")[0] || c.title;
  const medium = String(c.title || "").split(" · ").slice(1).join(" · ").trim();
  const stageDone = (i: number) => {
    const m = MILESTONES[i];
    return st !== 7 ? st >= m.paidAt : c.released >= quarter * BigInt(i + 1);
  };
  const currentStage = st === 6 || st === 7 ? -1 : st <= 0 ? 0 : st <= 2 ? 1 : st === 3 ? 2 : 3;
  const mood = st === 7 ? t.waitMood.closed
    : st === 6 ? t.waitMood.done
    : expired ? t.waitMood.late
    : st === 0 ? t.waitMood.start(shownArtist)
    : st === 1 ? t.waitMood.sketches(shownArtist)
    : st === 2 ? t.waitMood.reviewSketches
    : st === 3 ? t.waitMood.jpg(shownArtist)
    : st === 4 ? t.waitMood.finals(shownArtist)
    : t.waitMood.reviewFinals;
  const pieces = [
    { key: "sketches", label: t.fxStageNames.sketches, url: c.sketch_url, show: !!c.sketch_url && st >= 2 },
    { key: "jpg", label: t.fxStageNames.jpg, url: c.jpg_url, show: !!c.jpg_url && st >= 4 && st !== 7 },
    { key: "finals", label: t.fxStageNames.finals, url: c.work_url, show: !!c.work_url && st >= 5 && st !== 7 },
  ].filter((p) => p.show);
  const hero = pieces.at(-1);
  const actionHere = (stage: number) => {
    if (isArtist && !expired && stage === 0 && st === 0) return true;
    if (isArtist && !expired && stage === 1 && (st === 1 || st === 2)) return true;
    if (isCollector && stage === 1 && st === 2) return true;
    if (isArtist && !expired && stage === 2 && st === 3) return true;
    if (isArtist && !expired && stage === 3 && (st === 4 || st === 5)) return true;
    if (isCollector && stage === 3 && st === 5) return true;
    if (stage === 3 && st === 6) return true;
    if (isCollector && open && expired && stage === Math.max(0, currentStage)) return true;
    return false;
  };
  const note = <ActionError toast={toast} busy={busy} />;
  return (
    <>
      <a className="back" href="#/">{t.backTo(artistName)}</a>
      <article className="sheet ticket-sheet wait-art" data-testid="commission-wait">
        <header className="wait-head">
          <div className="wait-artist">
            {avatar ? <SafeImg className="wait-avatar" src={avatar} alt="" width={64} height={64} fallback={<span className="wait-avatar initial" aria-hidden>{shownArtist.charAt(0)}</span>} /> : <span className="wait-avatar initial" aria-hidden>{aName.charAt(0)}</span>}
            <div>
              <p className="wait-by">{shownArtist}</p>
              <ExampleLabel lang={en ? "en" : "es"} commission={c.id} addresses={[c.artist, c.collector]} />
            </div>
          </div>
          <h1 className="wait-title">{piece}</h1>
          {medium && <p className="wait-medium">{medium}</p>}
          {c.brief && <blockquote className="wait-brief">{c.brief}</blockquote>}
          <p className="wait-mood" data-testid="wait-mood">{mood}</p>
          <p className="wait-status"><span className={`stamp s${c.status}`} data-testid="commission-status">{commissionStatusLabel(st, isArtist ? "artist" : isCollector ? "buyer" : "other", artistHandle(artistSlug || (artist?.address === c.artist ? artist?.slug : undefined), shownArtist), en ? "en" : "es")}</span></p>
        </header>

        <ol className="wait-progress" aria-label={t.waitProgress}>
          {MILESTONES.map((m, i) => {
            const done = stageDone(i);
            const back = st === 7 && !done;
            const now = i === currentStage;
            return (
              <li key={m.k} className={"wait-step" + (done ? " done" : "") + (now ? " now" : "") + (back ? " back" : "")}>
                <span className="wait-dot" aria-hidden />
                <b>{t.fxStageNames[m.k]}</b>
              </li>
            );
          })}
        </ol>

        <div className="wait-gallery">
          {MILESTONES.map((m, i) => {
            const img = i === 1 ? c.sketch_url : i === 2 ? c.jpg_url : i === 3 ? c.work_url : "";
            const showImg = !!img && ((i === 1 && st >= 2) || (i === 2 && st >= 4 && st !== 7) || (i === 3 && st >= 5 && st !== 7));
            const here = actionHere(i);
            if (!showImg && !here) return null;
            return (
              <section key={m.k} className={"wait-stage" + (i === currentStage ? " now" : "")} data-stage={m.k}>
                {showImg && <StageArt url={img} alt={t.fxStageNames[m.k]} label={t.fxStageNames[m.k]} hero={hero?.url === img} />}
                {here && <div className="wait-actions">
                  {nudge && <p className="small">{t.nowTurn(next === "artist" ? aName : t.whoCommissioned)}</p>}
                  {isArtist && !expired && st === 0 && i === 0 && <>
                    <p>{t.acceptText(aName, usd(quarter))}</p>
                    <button className="btn ink" disabled={!!busy} onClick={() => step(t.accepting, () => escrow.accept(signer, id), t.accepted, "accepted")}>{t.acceptBtn}</button>
                  </>}
                  {isArtist && !expired && (st === 1 || st === 2) && i === 1 && <DeliverForm t={t} run={run} busy={busy} intro={st === 2 ? t.sketchesWait : t.sketchesText} label={st === 2 ? t.resendSketches : t.sendSketches}
                    onSend={(u: string, h: string) => step(t.sending, () => escrow.submitSketches(signer, id, u, h), t.sketchesSent, "sketches")} />}
                  {isCollector && st === 2 && i === 1 && <>
                    <p>{t.approveSketchesText(aName, usd(quarter))}</p>
                    <button className="btn ink" disabled={!!busy} onClick={() => step(t.approving, () => escrow.approveSketches(signer, id), t.sketchesApproved(aName), "sketches_ok")}>{t.approveSketchesBtn}</button>
                  </>}
                  {isArtist && !expired && st === 3 && i === 2 && <DeliverForm t={t} run={run} busy={busy} intro={t.jpgText(usd(quarter))} label={t.sendJpg}
                    onSend={(u: string, h: string) => step(t.sending, () => escrow.deliverJpg(signer, id, u, h), t.jpgSent, "jpg")} />}
                  {isArtist && !expired && (st === 4 || st === 5) && i === 3 && <DeliverForm t={t} run={run} busy={busy} dnda intro={st === 5 ? t.finalsWait : t.finalsText} label={st === 5 ? t.resendFinals : t.sendFinals}
                    onSend={(u: string, h: string, reg: string) => step(t.sending, async () => {
                      const pre = await API.prepareFinals(id, u, h).catch((e) => { if (e?.code === "hash_mismatch") throw e; return { url: u, hash: h }; });
                      const r = await escrow.deliverFinals(signer, id, pre.url || u, pre.hash || h);
                      if (reg) { const meNow = await API.me(); if (meNow.session?.address !== signer.address) await API.loginWallet(signer); await API.postJournal(id, { kind: "registry", text: reg }); }
                      return r;
                    }, t.finalsSent, "finals")} />}
                  {isCollector && st === 5 && i === 3 && <>
                    <p>{t.approveText(aName, usd(inEscrow))}</p>
                    <button className="btn ink" disabled={!!busy} onClick={() => step(t.approving, async () => { const r = await escrow.approve(signer, id); await API.storageSettled(id); return r; }, t.approved(aName), "cert")}>{t.approveBtn}</button>
                  </>}
                  {isCollector && open && expired && <>
                    <p>{c.released > 0n ? t.partialRefundText(usd(inEscrow), usd(c.released), aName) : t.refundText(usd(inEscrow))}</p>
                    <button className="btn rose" disabled={!!busy} onClick={() => step(t.refunding, () => escrow.refund(signer, id), t.refundedOk)}>{t.refundBtn}</button>
                  </>}
                  {st === 6 && i === 3 && <button className="btn ink" onClick={() => go(`#/certificado/${c.cert_id}`)}>{t.seeCert}</button>}
                  {note}
                </div>}
              </section>
            );
          })}
        </div>

        {!signer && <p className="small wait-signin">{t.enterToFollow}</p>}
        {isCollector && open && !expired && st !== 2 && <p className="wait-time">{t.hasTime(aName, fmtLeft(t, left))}</p>}
        {isArtist && open && expired && <p className="small">{t.expiredArtist}</p>}
        {st === 7 && <p>{t.closedRefund(usd(c.refunded))}</p>}
        {isCollector && st === 6 && P?.artist?.slug && <p className="small"><a href={`/@${P.artist.slug}#resenas`}>{t.writeReview}</a></p>}
        {!actionHere(0) && !actionHere(1) && !actionHere(2) && !actionHere(3) && note}

        <details className="pay-details" data-testid="pay-details">
          <summary>{t.payDetails}</summary>
          <p className="mono">{t.commissionNo} {pad(c.id)}</p>
          <p className="date">{fecha(created)}</p>
          <p className="label">{t.milestonesLabel}</p>
          <ol className="milestones">
            {MILESTONES.map((m, i) => {
              const done = stageDone(i);
              const back = st === 7 && !done;
              return (
                <li key={m.k} className={`ms ${done ? "done" : back ? "back" : ""}`}>
                  <span className="ms-n mono">{i + 1}</span>
                  <b>{t.fxStageNames[m.k]}</b>
                  <span className="small">25% · {cp(i === 3 ? c.total - quarter * 3n : quarter)}</span>
                  <span className="ms-stamp">{done ? t.msPaid : back ? t.msBack : ""}</span>
                </li>
              );
            })}
          </ol>
          <dl className="typed-list">
            <div><dt>{t.from}</dt><dd>{nameOf(c.collector)}</dd></div>
            <div><dt>{t.to}</dt><dd>{aName}</dd></div>
            <div><dt>{t.value}</dt><dd><Price usdc={S.fromUnits(c.total)} lang={en ? "en" : "es"} /></dd></div>
            <div><dt>{t.inEscrow}</dt><dd><b>{cp(inEscrow)}</b></dd></div>
            <div><dt>{t.paidTo(aName)}</dt><dd>{cp(c.released)}</dd></div>
            {c.refunded > 0n && <div><dt>{t.refunded}</dt><dd>{cp(c.refunded)}</dd></div>}
            <div><dt>{t.deadline}</dt><dd>{st === 5 || st === 6 ? t.fulfilled : st === 7 || expired ? t.expiredLc : t.expiresIn(fmtLeft(t, left))}</dd></div>
            <div><dt>{t.royalties}</dt><dd>{c.royalty_bps / 100}%</dd></div>
            {c.escrow && <div><dt>{t.feeLabel}</dt><dd data-testid="fee-ticket">{t.feeValue}</dd></div>}
            {snap?.shipping === "coordinate" && <div className="full"><dt>{t.shipH}</dt><dd>{t.shipCoordNote}</dd></div>}
            {snap?.shipping === "none" && isPhysical({ title: c.title }) && <div><dt>{t.shipH}</dt><dd>{t.shipNo}</dd></div>}
          </dl>
          {c.escrow && (
            <details className="tech-details">
              <summary>{t.techDetails}</summary>
              <dl className="kv tech-kv">
                <div><dt>{t.escrowAt}</dt><dd>{t.protectedPayHint} · <a href={accLink(c.escrow)} target="_blank" rel="noreferrer">{t.setExplorer}</a></dd></div>
              </dl>
            </details>
          )}
          {snap?.hash && (
            <details className="artist-terms">
              <summary>{t.termsAccepted}</summary>
              {snap.text && <div className="terms-preview-body">{snap.text.split(/\n\n+/).map((para: string, i: number) => <p key={i}>{para}</p>)}</div>}
              <p className="terms-hash mono small">{t.termsHashLabel}: {snap.hash}</p>
            </details>
          )}
          {pieces.length > 0 && (
            <ul className="pay-files">
              {pieces.map((p) => <li key={p.key}><span>{p.label}</span> {ipfsCid(p.url) ? <a href={gatewayUrl(p.url)} target="_blank" rel="noreferrer">{p.url}</a> : /^https?:/.test(p.url) ? <a href={p.url} target="_blank" rel="noreferrer">{p.url}</a> : p.url}</li>)}
            </ul>
          )}
          {logs.length > 0 && (
            <details className="tech-details">
              <summary>{t.diaryTech}</summary>
              <ul>{logs.map((l) => <li key={`tx-${l.hash}`}><span className="mono small">{l.at ? hora(new Date(l.at)) : ""}</span> {l.step}. <a href={txLink(l.hash)} target="_blank" rel="noreferrer">{t.seeLc}</a></li>)}</ul>
            </details>
          )}
        </details>

        <p className="small"><a href="/disputas">{t.disputesLink}</a></p>
        {st <= 5 && <Extension c={c} t={t} signer={signer} isArtist={isArtist} isCollector={isCollector} busy={busy} step={step} />}
        {c.extensions > 0 && <p className="small mono">{t.extCount(c.extensions)}</p>}
        <Journal id={id} t={t} isArtist={isArtist} run={run} tick={tick} signer={signer} artistAddr={c.artist} />
        {logs.length > 0 && (
          <div className="diary">
            <p className="label">{t.diary}</p>
            <ul className="diary-human">{logs.map((l) => <li key={l.hash}><span className="small">{l.at ? hora(new Date(l.at)) : ""}</span> {l.step}</li>)}</ul>
          </div>
        )}
      </article>
    </>
  );
}


function StageArt({ url, alt, label, hero }: { url: string; alt: string; label: string; hero?: boolean }) {
  const ipfsView = useIpfsPreview(url);
  if (!url) return null;
  const shown = ipfsCid(url) ? ipfsView : url;
  return (
    <figure className={"stage-art" + (hero ? " hero" : "")}>
      {isImg(shown) || isImg(url) ? <SafeImg src={shown} alt={alt} /> : <a href={url} target="_blank" rel="noreferrer">{label}</a>}
      <figcaption>{label}</figcaption>
    </figure>
  );
}

function CertQr({ url, label }: { url: string; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { if (ref.current) drawQr(ref.current, url, 132); }, [url]);
  return <canvas ref={ref} className="oc-qr" role="img" aria-label={label} />;
}

function Cert({ id, t, signer, run, setToast, tick, busy, nameOf, resolve, P }: any) {
  const [c, setC] = useState<S.Certificate | null | undefined>(undefined);
  const [cm, setCm] = useState<S.Commission | null>(null);
  const [reg, setReg] = useState("");
  useEffect(() => { escrow.certificate(id).then((x) => { setC(x); resolve(x.artist); resolve(x.collector); resolve(x.owner); escrow.get(x.commission_id).then(setCm).catch(() => {}); }).catch(() => setC(null)); }, [id, tick]);
  const [verifyOn, setVerifyOn] = useState(CONTRACT_ID);
  useEffect(() => { escrow.certContract(id).then(setVerifyOn).catch(() => {}); }, [id]);
  const [escrowId, setEscrowId] = useState("");
  const [stored, setStored] = useState<API.CertStorage | null>(null);
  const ipfsView = useIpfsPreview(c?.work_url || "");
  useEffect(() => {
    setStored(null);
    if (!c) return;
    const chainId = id > 100000 ? id - 100000 : c.id > 100000 ? c.id - 100000 : id;
    escrow.certContract(id).then((cc) => API.getCertStorage(cc, chainId)).then((r) => setStored(r)).catch(() => {});
  }, [c, id]);
  useEffect(() => { setEscrowId(""); escrow.certContract(id).then((cc) => id > 100000 ? S.certEscrow(cc, id - 100000) : cc).then((e) => setEscrowId(e || "")).catch(() => {}); }, [id]);
  useEffect(() => { if (c && !c.registry) API.getJournal(c.commission_id).then((es) => { const r = es.filter((e) => e.kind === "registry").pop(); if (r) setReg((v) => v || r.text); }).catch(() => {}); }, [c?.commission_id]);
  if (c === undefined) return <section className="sheet"><p className="mono">{t.loading}</p></section>;
  if (c === null) return <section className="sheet"><p>{t.notFoundCert(pad(id))}</p><a href="#/">{t.back}</a></section>;
  const d = new Date(Number(c.issued_at) * 1000);
  const isArtist = signer?.address === c.artist;
  const parts = String(c.title || "").split(" · ");
  const work = parts[0] || c.title;
  const medium = parts.slice(1).join(" · ").trim();
  const dims = (String(c.title).match(/(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*(cm|cms|mm)?/i) || null);
  const url = location.origin + location.pathname + "#/certificado/" + c.id;
  const registry = c.registry || reg;
  return (
    <>
      <a className="back no-print" href={"#/encargo/" + c.commission_id}>{t.backCommission}</a>
      <article className="official-cert" aria-label={t.ocTitle}>
        <div className="oc-head"><div className="oc-brand"><CenameMark className="logo-mark" />CENAME</div><div className="oc-id"><span>{t.ocCertNo}</span><b>{pad(c.id)}</b></div></div>
        <div className="example-slot"><ExampleLabel lang={t === DICTS.en ? "en" : "es"} certificate={c.id} commission={c.commission_id} addresses={[c.artist, c.collector, c.owner]} /></div>
        <h1 className="oc-title">{t.ocTitle}</h1>
        <p className="oc-cert-text">{t.certText(nameOf(c.artist), nameOf(c.collector), fecha(d), usd(c.amount), c.royalty_bps / 100)}</p>
        <div className="oc-main">
          <figure>{(() => { const shown = ipfsCid(c.work_url) ? (ipfsView || stored?.preview || "") : c.work_url; return isImg(shown) ? <SafeImg src={shown} alt={work} fallback={<a href={shown} target="_blank" rel="noreferrer">{shown}</a>} /> : ipfsCid(c.work_url) ? <a href={gatewayUrl(c.work_url)} target="_blank" rel="noreferrer">{c.work_url}</a> : <a href={c.work_url} target="_blank" rel="noreferrer">{c.work_url}</a>; })()}</figure>
          <dl className="oc-registry">
            <div><dt>{t.ocWork}</dt><dd>{work}</dd></div>
            {medium && <div><dt>{t.ocMedium}</dt><dd>{medium}</dd></div>}
            {dims && <div><dt>{t.ocDims}</dt><dd>{dims[1]} × {dims[2]}{dims[3] ? " " + dims[3].replace(/cms/i, "cm") : ""}</dd></div>}
            <div><dt>{t.fxArtist}</dt><dd>{nameOf(c.artist)}</dd></div>
            <div><dt>{t.ocCollector}</dt><dd>{nameOf(c.collector)}</dd></div>
            <div><dt>{t.ocOwner}</dt><dd>{nameOf(c.owner)}</dd></div>
            <div><dt>{t.ocCommission}</dt><dd>N.º {pad(c.commission_id)}</dd></div>
            <div><dt>{t.ocIssued}</dt><dd>{fecha(d)}</dd></div>
            <div><dt>{t.value}</dt><dd>{usd(c.amount)}</dd></div>
            <div><dt>{t.royalties}</dt><dd>{c.royalty_bps / 100}%</dd></div>
            <div><dt>{t.registry}</dt><dd>{registry || t.noRegistry}</dd></div>
          </dl>
        </div>
        <div className="oc-bottom">
          <div className="oc-record"><h2>{t.ocRecord}</h2>
            <dl className="oc-registry">
              <div><dt>{t.ocNetwork}</dt><dd>{t.ocTestnet}</dd></div>
              <div><dt>{t.ocContract}</dt><dd><a className="oc-mono" href={accLink(verifyOn)} target="_blank" rel="noreferrer">{verifyOn}</a></dd></div>
              <div><dt>{t.ocHash}</dt><dd><span className="oc-mono">{c.work_hash.replace(/cename\.lulox\.com\.ar/gi, "cename.com.ar")}</span></dd></div>
              {ipfsCid(c.work_url) && <div><dt>IPFS</dt><dd><a className="oc-mono" href={gatewayUrl(c.work_url)} target="_blank" rel="noreferrer">{c.work_url}</a></dd></div>}
              {stored?.original && stored.original !== c.work_url && <div><dt>IPFS</dt><dd><a className="oc-mono" href={"https://gateway.pinata.cloud/ipfs/" + stored.original.slice(7)} target="_blank" rel="noreferrer">{stored.original}</a></dd></div>}
              {(escrowId || (cm?.escrow && cm.artist === c.artist && cm.collector === c.collector)) && <div><dt>{t.ocEscrow}</dt><dd><a className="oc-mono" href={accLink(escrowId || cm!.escrow!)} target="_blank" rel="noreferrer">{escrowId || cm?.escrow}</a></dd></div>}
            </dl>
          </div>
          <div className="oc-verify"><CertQr url={url} label={t.ocQr} /><b>{t.ocVerify}</b><span className="oc-mono">{url.replace(/^https?:\/\//, "")}</span></div>
        </div>
        <div className="oc-foot"><span>{t.ocIssuedBy}</span><span>1 / 1</span></div>
      </article>
      <div className="oc-actions no-print">
        <button type="button" className="btn ink" onClick={() => { const fig = document.querySelector<HTMLImageElement>(".official-cert figure img"); const esc = escrowId || (cm?.escrow && cm.artist === c.artist && cm.collector === c.collector ? cm.escrow : ""); const ipfs = [ipfsCid(c.work_url) ? c.work_url : "", stored?.original && stored.original !== c.work_url ? stored.original : ""].filter(Boolean); downloadCertificatePdf({ certNo: t.ocCertNo + " " + pad(c.id), title: (() => { const label = document.querySelector(".official-cert .example-tag")?.textContent; return label ? t.ocTitle + " · " + label : t.ocTitle; })(), statement: t.certText(nameOf(c.artist), nameOf(c.collector), fecha(d), usd(c.amount), c.royalty_bps / 100), image: fig?.src || null, rows: [[t.ocWork, work], ...(medium ? [[t.ocMedium, medium] as [string, string]] : []), ...(dims ? [[t.ocDims, dims[1] + " × " + dims[2] + (dims[3] ? " " + dims[3] : "")] as [string, string]] : []), [t.fxArtist, nameOf(c.artist)], [t.ocCollector, nameOf(c.collector)], [t.ocOwner, nameOf(c.owner)], [t.ocCommission, "N.º " + pad(c.commission_id)], [t.ocIssued, fecha(d)], [t.value, usd(c.amount)]], bottom: [[t.royalties, c.royalty_bps / 100 + "%"], [t.registry, registry || t.noRegistry]], recordTitle: t.ocRecord, record: [[t.ocNetwork, t.ocTestnet], [t.ocContract, verifyOn], [t.ocHash, c.work_hash.replace(/cename\.lulox\.com\.ar/gi, "cename.com.ar")]], escrow: esc ? [t.ocEscrow, esc] : null, ipfs, verifyLabel: t.ocVerify, verifyUrl: url.replace(/^https?:\/\//, ""), qrUrl: url, issuedBy: t.ocIssuedBy }, "certificado-cename-" + pad(c.id) + ".pdf").catch(() => window.print()); }}>{t.ocDownload} <span aria-hidden>→</span></button>
        <ShareButton t={t} name={t.ocTitle + " " + pad(c.id)} url={url} />
      </div>
      <section className="sheet no-print">
        <details>
          <summary>{t.howRegister}</summary>
          <ol className="howto"><li><a href="https://www.argentina.gob.ar/justicia/derechodeautor" target="_blank" rel="noreferrer">{t.reg1}</a></li><li>{t.reg2}</li><li>{t.reg3}</li></ol>
          <p className="small">{t.regOther} <a href="/manual-dnda">{t.dndaManualLink}</a> · <a href="/tokenizacion">{t.tokenLink}</a></p>
        </details>
        {isArtist ? (
          <form className="form" onSubmit={(e) => { e.preventDefault(); run(t.savingReg, async () => { const r = await escrow.setRegistry(signer, id, reg.trim()); setToast({ msg: t.regSaved, hash: r.hash }); }); }}>
            <label>{t.fileNo}<input value={reg} onChange={(e) => setReg(e.target.value)} placeholder="EX-2026-12345678" required /></label>
            <button className="btn wide" disabled={!!busy}>{t.joinCert}</button>
          </form>
        ) : null}
      </section>
    </>
  );
}

const blankLink = (): LinkItem => ({ label: "", url: "", handle: "" });
const clean = (p: Artist): Artist => ({
  ...p,
  name: p.name.trim(), tagline: p.tagline.trim(), place: p.place.trim(), bio: p.bio.trim(),
  portfolio: p.portfolio && p.portfolio.url.trim() ? { label: "Portfolio", url: withHttps(p.portfolio.url.trim()), note: p.portfolio.note.trim() } : null,
  links: p.links.filter((l) => l.url.trim()).map((l) => ({ label: l.label.trim() || hostOf(l.url), url: withHttps(l.url.trim()), handle: l.handle.trim() })),
  works: p.works.filter((w) => w.src.trim()).map((w) => ({ ...w, src: w.src.startsWith("/") ? w.src : withHttps(w.src.trim()), title: w.title.trim() || "—" })),
  types: p.types.map((x, i) => {
    const ty = { ...x, id: x.id || `t${i}`, priceUsdc: +x.priceUsdc, deliveryDays: Math.max(1, Math.round(+x.deliveryDays)), royaltyPct: +x.royaltyPct };
    if (ty.priceCurrency === "ARS") ty.priceArs = Math.round(+ty.priceArs!);
    else delete ty.priceArs;
    if (ty.img && String(ty.img).trim()) ty.img = ty.img.startsWith("/") ? ty.img.trim() : withHttps(ty.img.trim());
    else delete ty.img;
    return ty;
  }),
  donation: { enabled: !!p.donation.enabled, suggestedUsdc: +p.donation.suggestedUsdc || 1 },
  googleEmail: (p.googleEmail || "").trim(),
  terms: cleanTerms(p.terms),
  kinds: p.kinds?.length ? p.kinds.filter((k) => KIND_IDS.includes(k)).slice(0, MAX_KINDS) : undefined,
});
const withHttps = (u: string) => (/^(https?:\/\/|\/)/.test(u) ? u : `https://${u}`);
const hostOf = (u: string) => { try { return new URL(withHttps(u)).hostname.replace(/^www\./, ""); } catch { return u; } };
const COLORS: CommissionType["color"][] = ["cielo", "rosa", "sol"];

function Uploader({ t, onUrl, multiple, label, run }: any) {
  const ref = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  return (
    <>
      <label className="btn small-btn file">
        {label}
        <input ref={ref} type="file" accept="image/*" multiple={multiple} className="sr" onChange={async (e) => {
          const files = [...(e.target.files || [])];
          if (!files.length) return;
          await run(t.uploading, async () => {
            for (const [i, f] of files.entries()) {
              try {
                setNote({ text: t.uploadingN(i + 1, files.length, 0) });
                onUrl(await API.upload(f, (x) => setNote({ text: t.uploadingN(i + 1, files.length, Math.round(x * 100)) })));
              } catch (er: any) { setNote({ text: `${f.name}: ${er?.message || ""}`, bad: true }); return; }
            }
            setNote(null);
          });
          if (ref.current) ref.current.value = "";
        }} />
      </label>
      {note && <span className={`small upload-note ${note.bad ? "bad" : ""}`} role="status">{note.text}</span>}
    </>
  );
}

function AvatarField({ t, d, set, run }: any) {
  const en = t === DICTS.en;
  const id = useId();
  const file = useRef<HTMLInputElement>(null);
  const link = useRef<HTMLInputElement>(null);
  const avatarButton = useRef<HTMLButtonElement>(null);
  const [showLink, setShowLink] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const action = d.avatar ? (en ? "Change photo" : "Cambiar foto") : t.uploadPhoto;
  useEffect(() => {
    if (showLink) {
      link.current?.focus({ preventScroll: true });
      link.current?.scrollIntoView({ block: "nearest" });
    }
  }, [showLink]);
  const initial = <span className="avatar-pick-initial" aria-hidden>{(d.name || "·").charAt(0)}</span>;
  const upload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    await run(t.uploading, async () => {
      try {
        setNote({ text: t.uploadingN(1, 1, 0) });
        set({ avatar: await API.upload(f, (x) => setNote({ text: t.uploadingN(1, 1, Math.round(x * 100)) })) });
        setNote(null);
        setShowLink(false);
      } catch (er: any) { setNote({ text: f.name + ": " + (er?.message || ""), bad: true }); }
    });
    if (file.current) file.current.value = "";
  };
  return (
    <div className="photo-row avatar-picker" data-avatar-field>
      <button ref={avatarButton} type="button" className="avatar-pick" aria-label={action} title={action}
        {...(!showLink ? { "data-path": "avatar" } : {})}
        onClick={() => file.current?.click()}>
        <SafeImg src={d.avatar} alt="" fallback={initial} />
        <span className="avatar-pick-camera" aria-hidden>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h3l2-3h6l2 3h5v13H2V7h2z" /><circle cx="12" cy="13" r="4" /></svg>
        </span>
      </button>
      <input ref={file} id={id} type="file" accept="image/*" className="sr" tabIndex={-1} aria-label={action} onChange={upload} />
      <div className="avatar-pick-actions">
        <label htmlFor={id} className="avatar-text-link primary">{action}</label>
        <span className="avatar-text-sep" aria-hidden>·</span>
        <button type="button" className="avatar-text-link secondary" aria-expanded={showLink} onClick={() => setShowLink(!showLink)}>{en ? "Paste a link" : "Pegá un link"}</button>
      </div>
      {showLink && <input ref={link} className="avatar-link-input" data-path="avatar" aria-label={en ? "Photo link" : "Link de la foto"} placeholder="https://…" inputMode="url" value={d.avatar}
        onFocus={(e) => { const el = e.currentTarget; setTimeout(() => el.scrollIntoView({ block: "nearest" }), 250); }}
        onChange={(e) => set({ avatar: e.target.value })} />}
      {note && <span className={"small upload-note avatar-pick-note" + (note.bad ? " bad" : "")} role={note.bad ? "alert" : "status"}
        ref={(el) => { if (el && note.bad) el.scrollIntoView({ block: "nearest" }); }}>{note.text}</span>}
    </div>
  );
}

function IdentityFields({ t, d, set, run, create, slugState, minimal }: any) {
  return (<>
    <label>{t.name}<input data-path="name" value={d.name} onChange={(e) => set({ name: e.target.value, ...(create && !slugState.touched ? { slug: toSlug(e.target.value) } : {}) })} maxLength={LIMITS.name} placeholder="Ana Pintora" /></label>
    {create && (
      <label>{t.handle}
        <span className="handle"><span className="mono">{location.host}/@</span><input value={d.slug} onChange={(e) => { slugState.touch(); set({ slug: toSlug(e.target.value) }); }} maxLength={24} /></span>
        {d.slug && <span className={`hint ${slugState.free ? "ok" : "bad"}`}>{slugState.free === null ? "…" : slugState.free ? t.handleFree : t.handleTaken}</span>}
      </label>
    )}
    {!minimal && <label>{t.tagline}<input data-path="tagline" value={d.tagline} onChange={(e) => set({ tagline: e.target.value })} maxLength={LIMITS.tagline} /></label>}
    {!minimal && <label>{t.place}<input data-path="place" value={d.place} onChange={(e) => set({ place: e.target.value })} maxLength={LIMITS.place} /></label>}
    <AvatarField t={t} d={d} set={set} run={run} />
    {!minimal && <label>{t.yourBio}<textarea data-path="bio" rows={4} value={d.bio} onChange={(e) => set({ bio: e.target.value })} maxLength={LIMITS.bio} /></label>}
  </>);
}
const toSlug = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9_]+/g, "").slice(0, 24);

function LinksWorksFields({ t, d, set, run, works = true }: any) {
  const setLink = (i: number, k: keyof LinkItem, v: string) => set({ links: d.links.map((l: LinkItem, j: number) => (j === i ? { ...l, [k]: v } : l)) });
  return (<>
    <label>{t.portfolioUrl}<input data-path="portfolio.url" value={d.portfolio?.url || ""} onChange={(e) => set({ portfolio: { label: "Portfolio", url: e.target.value, note: d.portfolio?.note || "" } })} placeholder="tunombre.com" /></label>
    <fieldset className="plain"><legend>{t.links}</legend>
      {d.links.map((l: LinkItem, i: number) => (
        <div className="link-row" key={i}>
          <input data-path={`links.${i}.label`} maxLength={LIMITS.linkLabel} aria-label={t.linkLabel} placeholder={t.linkLabel} value={l.label} onChange={(e) => setLink(i, "label", e.target.value)} />
          <input data-path={`links.${i}.url`} aria-label={t.linkUrl} placeholder="instagram.com/…" value={l.url} onChange={(e) => setLink(i, "url", e.target.value)} />
          <input data-path={`links.${i}.handle`} maxLength={LIMITS.linkHandle} aria-label={t.linkHandle} placeholder="@usuario" value={l.handle} onChange={(e) => setLink(i, "handle", e.target.value)} />
          <button type="button" className="link" onClick={() => set({ links: d.links.filter((_: any, j: number) => j !== i) })}>{t.remove}</button>
        </div>
      ))}
      {d.links.length < 12 && <button type="button" className="link" onClick={() => set({ links: [...d.links, blankLink()] })}>{t.addLink}</button>}
    </fieldset>
    {works && <fieldset className="plain"><legend>{t.works}</legend>
      <div className="thumbs">
        {d.works.map((w: any, i: number) => (
          <div className="thumb" key={i}>
            {w.src ? <SafeImg src={w.src} alt="" /> : <span className="ph" />}
            <input data-path={`works.${i}.title`} maxLength={LIMITS.workTitle} aria-label={t.workTitle} placeholder={t.workTitle} value={w.title} onChange={(e) => set({ works: d.works.map((x: any, j: number) => (j === i ? { ...x, title: e.target.value } : x)) })} />
            {!w.src.startsWith("/") && <input data-path={`works.${i}.src`} aria-label={t.linkUrl} placeholder="https://…" value={w.src} onChange={(e) => set({ works: d.works.map((x: any, j: number) => (j === i ? { ...x, src: e.target.value } : x)) })} />}
            <button type="button" className="link" onClick={() => set({ works: d.works.filter((_: any, j: number) => j !== i) })}>{t.remove}</button>
          </div>
        ))}
      </div>
      {d.works.length < 16 && <div className="row">
        <Uploader t={t} run={run} multiple label={t.uploadWorks} onUrl={(u: string) => set((p: Artist) => ({ works: [...p.works, { src: u, title: "" }] }))} />
        <button type="button" className="link" onClick={() => set({ works: [...d.works, { src: "", title: "" }] })}>{t.addWorkUrl}</button>
      </div>}
    </fieldset>}
  </>);
}

function PriceField({ t, x, i, d, set }: { t: T; x: CommissionType; i: number; d: Artist; set: (p: Partial<Artist>) => void }) {
  const rate = useRate();
  const en = t === DICTS.en;
  const currency: PriceCurrency = x.priceCurrency === "ARS" ? "ARS" : "USDC";
  const previous = useRef<{ original: CommissionType; converted: number } | null>(null);
  const update = (v: Partial<CommissionType>) => set({ types: d.types.map((y: CommissionType, j: number) => (j === i ? { ...y, ...v } : y)) });
  const choose = (next: PriceCurrency) => {
    if (next === currency) return;
    const prev = previous.current;
    const valueNow = currency === "ARS" ? +x.priceArs! : +x.priceUsdc;
    if (prev && prev.converted === valueNow && (prev.original.priceCurrency === "ARS" ? "ARS" : "USDC") === next) {
      previous.current = null;
      const { priceArs: _a, priceCurrency: _c, ...rest } = x;
      const restored: CommissionType = { ...rest, priceUsdc: prev.original.priceUsdc };
      if (prev.original.priceCurrency) restored.priceCurrency = prev.original.priceCurrency;
      if (prev.original.priceCurrency === "ARS") restored.priceArs = prev.original.priceArs;
      set({ types: d.types.map((y: CommissionType, j: number) => (j === i ? restored : y)) });
      return;
    }
    if (validRate(rate)) previous.current = { original: { ...x }, converted: next === "ARS" ? toArs(+x.priceUsdc || 0, rate) : toUsdc(+(x.priceArs || 0), rate) };
    if (next === "ARS") {
      if (!validRate(rate)) return;
      update({ priceCurrency: "ARS", priceArs: toArs(+x.priceUsdc || 0, rate) });
    } else {
      const { priceArs, ...rest } = x;
      const value = validRate(rate) ? toUsdc(+(priceArs || 0), rate) : +x.priceUsdc;
      set({ types: d.types.map((y: CommissionType, j: number) => (j === i ? { ...rest, priceCurrency: "USDC", priceUsdc: value } : y)) });
    }
  };
  const max = currency === "ARS" ? (LIMITS.priceMax !== null && validRate(rate) ? Math.floor(LIMITS.priceMax * rate) : undefined) : LIMITS.priceMax ?? undefined;
  return (
    <div className="price-field">
      <div className="price-currency" role="group" aria-label={en ? "Currency" : "Moneda"}>
        {(["ARS", "USDC"] as const).map((c) => (
          <button key={c} type="button" aria-pressed={currency === c} disabled={c === "ARS" && currency !== "ARS" && !validRate(rate)} onClick={() => choose(c)}>{c}</button>
        ))}
      </div>
      <label>{en ? "Price" : "Valor"} ({currency})
        <input data-path={`types.${i}.priceUsdc`} type="number" inputMode={currency === "ARS" ? "numeric" : "decimal"} min={currency === "ARS" ? "1" : "0.1"} max={max} step={currency === "ARS" ? "1" : "any"}
          value={currency === "ARS" ? x.priceArs ?? "" : x.priceUsdc}
          onChange={(e) => {
            const v = e.target.value;
            if (currency === "ARS") update({ priceArs: (v === "" ? "" : v) as any, priceUsdc: validRate(rate) ? toUsdc(+v, rate) : x.priceUsdc });
            else update({ priceUsdc: v as any });
          }} />
      </label>
      {currency === "ARS" && validRate(rate) && +x.priceUsdc > 0 && <span className="price-equiv"><Price offer={withRate(x, rate)} lang={en ? "en" : "es"} /></span>}
      {currency === "USDC" && validRate(rate) && +x.priceUsdc > 0 && <span className="price-equiv">{formatArs(toArs(+x.priceUsdc, rate), en ? "en" : "es")}</span>}
      <p className="price-legal">{en
        ? "Payment is held and released in USDC. Pesos are converted at the rate when the commission is signed, and their value is subject to exchange rate changes."
        : "El pago queda guardado y se libera en USDC. Los pesos se convierten con la cotización del momento de la firma y su valor queda sujeto al tipo de cambio."} <a href="/legal#moneda" target="_blank" rel="noreferrer">Legal</a></p>
    </div>
  );
}

function TypesFields({ t, d, set, run }: any) {
  const setType = (i: number, k: keyof CommissionType, v: any) => set({ types: d.types.map((x: CommissionType, j: number) => (j === i ? { ...x, [k]: v } : x)) });
  return (<>
    {d.types.map((x: CommissionType, i: number) => (
      <fieldset key={i} className={`type-edit ${x.color}`}>
        <legend>{x.name || "…"}</legend>
        <div className="type-photo-edit">
          {x.img ? <SafeImg src={x.img} alt="" /> : null}
          <div className="row">
            <Uploader t={t} run={run} label={t.changePhoto} onUrl={(u: string) => setType(i, "img", u)} />
            {x.img ? <button type="button" className="link" onClick={() => setType(i, "img", undefined)}>{t.removePhoto}</button> : null}
          </div>
        </div>
        <label>{t.name}<input data-path={`types.${i}.name`} value={x.name} onChange={(e) => setType(i, "name", e.target.value)} maxLength={LIMITS.typeName} /></label>
        <label>{t.technique}<input data-path={`types.${i}.medium`} value={x.medium} onChange={(e) => setType(i, "medium", e.target.value)} maxLength={LIMITS.typeMedium} /></label>
        <label>{t.oneLine}<input data-path={`types.${i}.blurb`} value={x.blurb} onChange={(e) => setType(i, "blurb", e.target.value)} maxLength={LIMITS.typeBlurb} /></label>
        <PriceField t={t} x={x} i={i} d={d} set={set} />
        <div className="grid3">
          <label>{t.deliveryDays}<input data-path={`types.${i}.deliveryDays`} type="number" inputMode="numeric" min="1" max={LIMITS.daysMax} step="1" value={x.deliveryDays} onChange={(e) => setType(i, "deliveryDays", e.target.value)} /></label>
          <label>{t.royaltiesPct}<input data-path={`types.${i}.royaltyPct`} type="number" inputMode="decimal" min="0" max={LIMITS.royaltyMax} step="any" value={x.royaltyPct} onChange={(e) => setType(i, "royaltyPct", e.target.value)} /></label>
        </div>
        {d.types.length > 1 && <button type="button" className="link" onClick={() => set({ types: d.types.filter((_: any, j: number) => j !== i) })}>{t.remove}</button>}
      </fieldset>
    ))}
    <p className="small in4-note">{t.in4Note}</p>
    {d.types.length < 6 && <button type="button" className="link" onClick={() => set({ types: [...d.types, { ...t.defaultTypes[0], id: `t${Date.now() % 100000}`, color: COLORS[d.types.length % 3] }] })}>{t.addType}</button>}
    <fieldset className="type-edit sol">
      <legend>{t.donations}</legend>
      <label className="check"><input type="checkbox" checked={d.donation.enabled} onChange={(e) => set({ donation: { ...d.donation, enabled: e.target.checked } })} /> {t.showDonation}</label>
      <label>{t.suggested}<input data-path="donation.suggestedUsdc" type="number" inputMode="decimal" min="0.5" max={LIMITS.donationMax ?? undefined} step="any" value={d.donation.suggestedUsdc} onChange={(e) => set({ donation: { ...d.donation, suggestedUsdc: e.target.value } })} /></label>
    </fieldset>
  </>);
}

function useDraft(init: Artist) {
  const [d, setD] = useState<Artist>(init);
  const set = (patch: Partial<Artist> | ((p: Artist) => Partial<Artist>)) => setD((p) => ({ ...p, ...(typeof patch === "function" ? patch(p) : patch) }));
  return { d, set, setD };
}

function Editor({ t, P, signer, run, setToast, busy, me, signIn }: any) {
  const pub: API.ProfileView = P.published;
  const lang = t === DICTS.en ? "en" : "es";
  const { d, set, setD } = useDraft(P.artist);
  const slug = P.artist.slug;
  const draftKey = `cename.draft.${slug}`;
  const formRef = useRef<HTMLDivElement>(null);
  const [problem, setProblem] = useState("");
  const [restored, setRestored] = useState(false);
  const json = (a: Artist) => JSON.stringify(clean(a));
  const dirty = useMemo(() => json(d) !== json(P.artist), [d, P.artist]);
  const dirtyRef = useRef(false); dirtyRef.current = dirty;
  useEffect(() => { if (!dirtyRef.current) setD(P.artist); }, [slug, pub.canEdit, JSON.stringify(P.artist.types)]);
  useEffect(() => {
    if (!pub.canEdit) return;
    try {
      const raw = localStorage.getItem(draftKey);
      if (!raw) return;
      const saved: Artist = JSON.parse(raw);
      if (json(saved) === json(P.artist)) return localStorage.removeItem(draftKey);
      setD({ ...P.artist, ...saved, address: P.artist.address }); setRestored(true);
    } catch { localStorage.removeItem(draftKey); }
  }, [slug, pub.canEdit]);
  useEffect(() => {
    if (!pub.canEdit) return;
    try { dirty ? localStorage.setItem(draftKey, JSON.stringify(d)) : localStorage.removeItem(draftKey); } catch {}
  }, [d, dirty, pub.canEdit]);
  const discardDraft = () => { localStorage.removeItem(draftKey); setD(P.artist); setRestored(false); setProblem(""); };
  const fail = (pr: { path: string }, text: string) => {
    setProblem(text);
    const el = formRef.current?.querySelector<HTMLElement>(`[data-path="${pr.path}"]`);
    formRef.current?.querySelectorAll("[aria-invalid]").forEach((x) => x.removeAttribute("aria-invalid"));
    if (el) { el.setAttribute("aria-invalid", "true"); el.scrollIntoView({ block: "center" }); el.focus({ preventScroll: true }); }
  };
  const clearProblem = () => { if (problem) { setProblem(""); formRef.current?.querySelectorAll("[aria-invalid]").forEach((x) => x.removeAttribute("aria-invalid")); } };
  const save = async () => {
    setProblem("");
    const c = clean(d);
    if (c.types.some((x) => x.priceCurrency === "ARS")) {
      const r = await loadRate();
      if (validRate(r)) c.types = c.types.map((x) => withRate(x, r));
    }
    const pr = checkProfile({ ...c, slug });
    if (pr) return fail(pr, describeProblem(pr, c, lang));
    await run(t.saving, async () => {
      try { await API.saveProfile(c, signer); }
      catch (e: any) {
        if (e?.problem) return fail(e.problem, describeProblem(e.problem, c, lang));
        return setProblem(e?.message || String(e));
      }
      localStorage.removeItem(draftKey); setRestored(false);
      P.saveLocal(null); setToast({ msg: t.saved });
    });
  };
  const canSign = signer && signer.address === pub.address && !pub.canEdit;
  return (
    <>
      <a className="back" href="#/">{t.backTo(P.artist.name)}</a>
      <section className="sheet">
        <p className="label">{t.artistMode}</p>
        <h2 className="h">{t.studioTitle}</h2>
        <p>{t.studioText}</p>
        {P.local && <p className="note">{t.localChanges} <button className="link" onClick={() => P.saveLocal(null)}>{t.discard}</button></p>}
        {restored && <p className="note">{t.draftRestored} <button className="link" onClick={discardDraft}>{t.discardDraft}</button></p>}
        <div className="form" ref={formRef} onInput={clearProblem}>
          {pub.canEdit && (<>
            <IdentityFields t={t} d={d} set={set} run={run} />
            <LinksWorksFields t={t} d={d} set={set} run={run} works={d.kind !== "collector"} />
            <div className="artist-mode">
              <label className="check"><input type="checkbox" checked={d.kind !== "collector"} onChange={(e) => {
                if (e.target.checked) set({ kind: "artist", types: d.types.length ? d.types : t.defaultTypes.map((x: CommissionType) => ({ ...x })), donation: d.donation?.enabled ? d.donation : { enabled: true, suggestedUsdc: 2 } });
                else set({ kind: "collector" });
              }} /> {t.enableArtistMode}</label>
              <p className="small hint">{t.enableArtistHint}</p>
            </div>
            {d.kind !== "collector" && <KindsFields t={t} lang={lang} d={d} set={set} />}
            {d.kind !== "collector" && <TypesFields t={t} d={d} set={set} run={run} />}
            {d.kind !== "collector" && <TermsFields t={t} lang={t === DICTS.en ? "en" : "es"} d={d} set={set} />}
            {d.kind !== "collector" && <CopyFields t={t} d={d} set={set} />}
            <label>{t.googleEdit}<input data-path="googleEmail" type="email" value={d.googleEmail || ""} onChange={(e) => set({ googleEmail: e.target.value })} placeholder="tu@gmail.com" /></label>
          </>)}
          {!pub.canEdit && <label>{t.yourBio}<textarea data-path="bio" rows={4} value={d.bio} onChange={(e) => set({ bio: e.target.value })} maxLength={LIMITS.bio} /></label>}
          {P.isKatho && !pub.canEdit && <button className="btn wide" onClick={() => { const c = clean(d); P.saveLocal({ types: c.types, bio: c.bio, donation: c.donation, terms: c.terms }); setToast({ msg: t.savedLocal }); }}>{t.saveLocal}</button>}
          {pub.canEdit && problem && <p className="note err" role="alert"><span><b>{t.saveFailed}</b> {problem} {t.changesKept}</span></p>}
          {pub.canEdit ? <><button className="btn ink wide" disabled={!!busy} onClick={save}>{t.saveProfile}</button>
            <p className="small save-state" role="status">{busy ? busy : dirty ? t.unsaved : t.allSaved}</p></>
            : canSign ? <button className="btn ink wide" disabled={!!busy} onClick={signIn}>{t.signToEdit}</button>
            : <p className="small">{t.notOwnerDemo()}</p>}
          {!pub.canEdit && pub.hasGoogle && <GoogleButton t={t} run={run} />}
        </div>
      </section>
    </>
  );
}

function Create({ t, signer, wallet, demo, setupDemo, connect, run, setToast, busy, me, signIn, pickRole, role, setEnterOpen }: any) {
  const blank: Artist = { slug: "", name: "", tagline: "", place: "", bio: "", address: "", avatar: "", portfolio: null, links: [], awards: [], works: [], types: [], donation: { enabled: false, suggestedUsdc: 1 }, kind: "collector" };
  const { d, set } = useDraft(blank);
  const [stepN, setStep] = useState(0);
  const [touched, setTouched] = useState(false);
  const [free, setFree] = useState<boolean | null>(null);
  useEffect(() => {
    if (!SLUG_RE.test(d.slug)) { setFree(false); return; }
    setFree(null);
    const x = setTimeout(() => API.checkSlug(d.slug).then((r) => setFree(r.available)).catch(() => setFree(false)), 350);
    return () => clearTimeout(x);
  }, [d.slug]);
  const signedIn = !!me.session?.address && me.session.address === signer?.address;
  useEffect(() => { if (stepN === 0 && signedIn && !me.profile) setStep(1); }, [signedIn, me.profile]);
  useEffect(() => {
    if (!d.name && me.session?.name) {
      const name = me.session.name as string;
      set({ name, ...(!touched ? { slug: toSlug(name) } : {}), googleEmail: me.session.email || d.googleEmail });
    }
  }, [me.session?.name]);
  const publish = () => run(t.publishing, async () => {
    const c = clean({ ...d, kind: "collector", types: [], donation: { enabled: false, suggestedUsdc: 1 }, address: signer.address, googleEmail: d.googleEmail || me.session?.email || "" });
    const pr = checkProfile(c);
    if (pr) { setToast({ msg: describeProblem(pr, c, t === DICTS.en ? "en" : "es"), err: true }); return; }
    let r: { slug: string };
    try { r = await API.createProfile(c, signer); }
    catch (e: any) { if (e?.problem) { setToast({ msg: describeProblem(e.problem, c, t === DICTS.en ? "en" : "es"), err: true }); return; } throw e; }
    setToast({ msg: t.published });
    location.href = `/@${r.slug}${new URLSearchParams(location.search).get("artista") === "1" ? "#/artista" : ""}`;
  });
  const can1 = d.name.trim() && free;
  return (
    <>
      <section className="hero create-hero">
        <div className="sun" aria-hidden /><div className="band" aria-hidden /><div className="star" aria-hidden>★</div>
        <h1 className="h1-sm">{t.createTitle}</h1>
        <p className="claim">{t.createText}</p>
      </section>
      <section className="sheet create">
        {stepN === 0 && (<>
          <p className="label">{t.step0}</p>
          <p>{t.step0Text}</p>
          {!signer ? (
            <div className="enter">
              <button className="btn ink" disabled={!!busy} onClick={() => setEnterOpen(true)}>{t.login}</button>
            </div>
          ) : me.profile && signedIn ? (
            <p>{t.alreadyProfile} <a href={`/@${me.profile.slug}`}>{t.viewProfile}</a></p>
          ) : (<>
            <p className="small">{selfName(me || {}, signer)}</p>
            <button className="btn ink wide" disabled={!!busy} onClick={signIn}>{t.signIn}</button>
          </>)}
        </>)}
        {stepN === 1 && (<div className="form create-form">
          <p className="small">{t.signedAs(selfName(me || {}, signer))}</p>
          <IdentityFields t={t} d={d} set={set} run={run} create minimal slugState={{ touched, touch: () => setTouched(true), free }} />
          <button className="btn ink wide" disabled={!can1 || !!busy} onClick={() => (can1 ? publish() : setToast({ msg: t.needName, err: true }))}>{t.publish}</button>
        </div>)}
      </section>
    </>
  );
}

function GoogleButton({ t, run, onCredential, quiet }: any) {
  const [cid, setCid] = useState<string | null | undefined>(undefined);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { API.config().then((c) => setCid(c.google)).catch(() => setCid(null)); }, []);
  useEffect(() => {
    if (!cid || !ref.current) return;
    const init = () => {
      const g = (window as any).google?.accounts?.id; if (!g) return;
      g.initialize({ client_id: cid, callback: (r: any) => (onCredential ? onCredential(r.credential) : run(t.signingIn, async () => { await API.loginGoogle(r.credential); })) });
      if (!ref.current) return;
      const modal = ref.current.closest(".modal.login");
      const cs = modal ? getComputedStyle(modal) : null;
      const width = modal && cs ? Math.min(360, Math.floor(modal.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight))) : 320;
      g.renderButton(ref.current, { theme: document.documentElement.classList.contains("dark") ? "filled_black" : "outline", size: "large", shape: "rectangular", text: "continue_with", width, locale: document.documentElement.lang === "en" ? "en" : "es" });
    };
    if ((window as any).google?.accounts?.id) return init();
    const sc = document.createElement("script"); sc.src = "https://accounts.google.com/gsi/client"; sc.async = true; sc.onload = init; document.head.appendChild(sc);
  }, [cid]);
  if (cid === undefined) return null;
  return cid ? <div className="gbtn" ref={ref} aria-label={t.googleSignIn} /> : quiet ? null : <p className="small">{t.googleOff}</p>;
}

function Extension({ c, t, isArtist, isCollector, busy, step, signer }: any) {
  const [days, setDays] = useState("3");
  const [reason, setReason] = useState("");
  const pending = c.ext_deadline > 0n;
  const newDate = (d: bigint) => hora(new Date(Number(d) * 1000));
  if (!pending && !isArtist) return null;
  return (
    <div className="ext">
      <p className="label">{t.extTitle}</p>
      {pending ? (<>
        <p>{t.extPending(newDate(c.ext_deadline))}</p>
        {c.ext_reason && <blockquote>«{c.ext_reason}»</blockquote>}
        {isCollector && <div className="row">
          <button className="btn ink" disabled={!!busy} onClick={() => step(t.extAccepting, () => escrow.acceptExtension(signer, c.id), t.extAccepted(newDate(c.ext_deadline)), "extension_ok")}>{t.extAccept}</button>
          <button className="btn rose" disabled={!!busy} onClick={() => step(t.extRejecting, () => escrow.rejectExtension(signer, c.id), t.extRejected, "extension_no")}>{t.extReject}</button>
        </div>}
        {!isCollector && <p className="small">{t.extWaiting}</p>}
      </>) : isArtist && (
        <details>
          <summary>{t.extAsk}</summary>
          <form className="form" onSubmit={(e) => { e.preventDefault(); const nd = Number(c.deadline) + Math.round(Number(days) * 86400); step(t.extSending, () => escrow.requestExtension(signer, c.id, nd, reason.trim()), t.extSent, "extension"); }}>
            <label>{t.extDays}<input type="number" min="1" max="120" step="1" value={days} onChange={(e) => setDays(e.target.value)} required /></label>
            <label>{t.extReason}<input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} required placeholder={t.extReasonPh} /></label>
            <button className="btn wide" disabled={!!busy}>{t.extSend}</button>
          </form>
        </details>
      )}
    </div>
  );
}

function Journal({ id, t, isArtist, run, tick, signer, artistAddr }: any) {
  const [items, setItems] = useState<API.JournalEntry[] | null>(null);
  const [kind, setKind] = useState<"note" | "sketch" | "progress">("note");
  const [text, setText] = useState("");
  const [img, setImg] = useState<{ url: string; hash: string } | null>(null);
  const [me, setMe] = useState<string | null>(null);
  useEffect(() => { API.getJournal(id).then(setItems).catch(() => setItems([])); API.me().then((m) => setMe(m.session?.address || null)).catch(() => {}); }, [id, tick]);
  const signedAsArtist = me === artistAddr;
  const post = () => run(t.jSaving, async () => { setItems(await API.postJournal(id, { kind, text: text.trim(), ...(img ? { img: img.url, hash: img.hash } : {}) })); setText(""); setImg(null); });
  if (!items) return null;
  if (!items.length && !isArtist) return null;
  return (
    <div className="journal">
      <p className="label">{t.jTitle}</p>
      {items.length === 0 && <p className="small">{t.jEmpty}</p>}
      <ul className="jlist">
        {items.map((e, i) => (
          <li key={i} className={`j ${e.kind}`}>
            <span className="mono small">{hora(new Date(e.at))} · <b>{t.jKinds[e.kind]}</b></span>
            {e.text && <p>{e.text}</p>}
            {e.img && <a className="image-link" href={S.fixHost(e.img)} target="_blank" rel="noreferrer"><SafeImg src={S.fixHost(e.img)} alt={e.text || t.jKinds.sketch} loading="lazy" /></a>}
            {e.hash && (
              <details className="tech-details nested">
                <summary>{t.techDetails}</summary>
                <span className="mono small wrap">{e.hash}</span>
              </details>
            )}
          </li>
        ))}
      </ul>
      {isArtist && (signedAsArtist ? (
        <form className="form jform" onSubmit={(e) => { e.preventDefault(); post(); }}>
          <div className="switch" role="radiogroup" aria-label={t.jKind}>
            {(["note", "sketch", "progress"] as const).map((k) => <button type="button" key={k} role="radio" aria-checked={kind === k} className={kind === k ? "on" : ""} onClick={() => setKind(k)}>{t.jKinds[k]}</button>)}
          </div>
          <label>{t.jText}<textarea rows={3} maxLength={600} value={text} onChange={(e) => setText(e.target.value)} placeholder={t.jPh[kind]} /></label>
          <div className="row">
            <label className="btn small-btn file">{img ? t.jImgOk : t.jImg}<input type="file" accept="image/*" className="sr" onChange={async (e) => {
              const f = e.target.files?.[0]; if (!f) return;
              const h = "sha256:" + (await S.sha256(await f.arrayBuffer()));
              await run(t.uploading, async () => setImg({ url: await API.upload(f), hash: h }));
            }} /></label>
            {img && <SafeImg className="jthumb" src={img.url} alt="" />}
          </div>
          <button className="btn ink wide" disabled={!text.trim() && !img}>{t.jPost}</button>
        </form>
      ) : signer?.address === artistAddr ? (
        <button className="btn wide" onClick={() => run(t.signingIn, async () => { await API.loginWallet(signer); setMe(signer.address); })}>{t.jSignIn}</button>
      ) : null)}
    </div>
  );
}

function About({ t }: any) {
  useEffect(() => { document.title = `${t.aboutTitle} · CENAME`; }, [t]);
  return (
    <>
      <a className="back" href="/">{t.back}</a>
      <article className="sheet longpage about-page">
        <h1 className="h"><CenameMark className="seal-mark" />{t.aboutTitle}</h1>
        {t.aboutBody.map((p: string) => <p key={p}>{p}</p>)}
        <p>{t.aboutCode}{" "}<a href="https://github.com/luloxi/cename" target="_blank" rel="noreferrer">{t.aboutCodeLink} ↗</a></p>
        <h2 className="h">{t.aboutUsTitle}</h2>
        <p>{t.aboutUs}</p>
        <div className="about-people">
          <section className="about-person">
            <h3>Lulox</h3>
            <p className="about-links">
              <a href="https://lulox.com.ar/" target="_blank" rel="noreferrer">{t.aboutSite} ↗</a>
              <a href="https://github.com/luloxi" target="_blank" rel="noreferrer">GitHub ↗</a>
              <a href="https://x.com/LuloxDev" target="_blank" rel="noreferrer">X ↗</a>
              <a href="https://instagram.com/lulo.bianco" target="_blank" rel="noreferrer">Instagram ↗</a>
            </p>
          </section>
          <section className="about-person">
            <h3>Kathonejo</h3>
            <p className="about-links">
              <a href="https://kathonejo.com/" target="_blank" rel="noreferrer">{t.aboutSite} ↗</a>
              <a href="https://www.instagram.com/kathonejo" target="_blank" rel="noreferrer">Instagram ↗</a>
              <a href="https://x.com/kathonejo" target="_blank" rel="noreferrer">X ↗</a>
              <a href="https://farcaster.xyz/kathonejo" target="_blank" rel="noreferrer">Farcaster ↗</a>
              <a href="https://objkt.com/users/tz1RJrNjLgJfuJvWEvBgzBXdbeCnL5SKxMyj" target="_blank" rel="noreferrer">objkt ↗</a>
            </p>
          </section>
        </div>
      </article>
    </>
  );
}

function Disputes({ t, embedded }: any) {
  useEffect(() => { document.title = t.disputesTitle + " · CENAME"; }, [t]);
  return (
    <>
      {!embedded && <a className="back" href="/">{t.back}</a>}
      <section className="sheet longpage disputes">
        <h1 className="h"><CenameMark className="seal-mark" />{t.disputesTitle}</h1>
        <p>{t.disputesLede}</p>
        {t.disputesBody.map(([h, p]: [string, string]) => (<div key={h} className="term"><h2>{h}</h2><p>{p}</p></div>))}
      </section>
    </>
  );
}

function Legal({ t }: any) {
  useEffect(() => { document.title = "Legal · CENAME"; }, []);
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const desde = q.get("desde");
    if (desde) {
      q.delete("desde");
      const qs = q.toString();
      const hash = location.hash && location.hash !== "#" ? location.hash : "#" + desde;
      history.replaceState(null, "", "/legal" + (qs ? "?" + qs : "") + hash);
    }
    const id = decodeURIComponent(location.hash.slice(1));
    if (!id) return;
    const f = () => document.getElementById(id)?.scrollIntoView({ block: "start", behavior: "instant" });
    f();
    const timer = window.setTimeout(f, 400);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <>
      <a className="back legal-back" href="/">{t.back}</a>
      <nav className="legal-index" aria-label="Legal">
        <a href="#terminos">{t.termsTitle}</a>
        <a href="#disputas">{t.disputesTitle}</a>
        <a href="#tokenizacion">{t.footToken}</a>
      </nav>
      <div id="terminos" className="legal-part"><Terms t={t} embedded /></div>
      <div id="disputas" className="legal-part"><Disputes t={t} embedded /></div>
      <div id="tokenizacion" className="legal-part"><Tokenization t={t} embedded /></div>
    </>
  );
}

function Terms({ t, embedded }: any) {
  useEffect(() => { document.title = `${t.termsTitle} · CENAME`; }, [t]);
  useEffect(() => { if (location.hash === "#regalias" || location.hash === "#moneda") document.getElementById(location.hash.slice(1))?.scrollIntoView(); }, []);
  return (
    <>
      {!embedded && <a className="back" href="/">{t.back}</a>}
      <section className="sheet terms">
        <h1 className="h"><CenameMark className="seal-mark" />{t.termsTitle}</h1>
        {t.termsBody.map(([h, p]: [string, string]) => (<div key={h} className="term" id={h === CURRENCY_TERMS.es[0] || h === CURRENCY_TERMS.en[0] ? "moneda" : /^(Regal|Royal)/.test(h) ? "regalias" : undefined}><h2>{h}</h2><p>{p}</p></div>))}
        <p className="small">{t.termsUpdated}</p>
      </section>
    </>
  );
}

let followCache: API.Follows | null = null;
const followSubs = new Set<(f: API.Follows) => void>();
const setFollows = (f: API.Follows) => { followCache = f; followSubs.forEach((x) => x(f)); };
function useFollows(tick: number) {
  const [f, setF] = useState<API.Follows | null>(followCache);
  useEffect(() => { followSubs.add(setF); return () => { followSubs.delete(setF); }; }, []);
  useEffect(() => { API.getFollows().then(setFollows).catch(() => {}); }, [tick]);
  return f;
}
function FollowButton({ t, slug, signer, run, setEnterOpen, setToast, tick, me }: any) {
  const f = useFollows(tick);
  const on = !!f?.slugs?.includes(slug);
  const toggle = () => {
    if (!signer && !me.session) { setEnterOpen(true); return setToast({ msg: t.enterToFollowArtist }); }
    run(on ? t.unfollowing : t.following, async () => {
      if (signer && me.session?.address !== signer.address) await API.loginWallet(signer);
      setFollows(await (on ? API.unfollow(slug) : API.follow(slug)));
    });
  };
  return <button className={`chip follow ${on ? "on" : ""}`} aria-pressed={on} onClick={toggle}>{on ? t.followingLabel : t.followBtn}</button>;
}

function Mine(ctx: any) {
  const { t, mine, tick, nameOf, artistName, me, signer, signIn, busy, setEnterOpen } = ctx;
  const f = useFollows(tick);
  const [dir, setDir] = useState<API.Card[] | null>(null);
  const [items, setItems] = useState<(S.Commission & { slug?: string })[] | null>(null);
  useEffect(() => { API.directory().then(setDir).catch(() => setDir([])); document.title = `${t.myCommissions} · CENAME`; }, []);
  const [tab, setTab] = useState<"sent" | "received">("sent");
  const tabInit = useRef(false);
  useEffect(() => {
    let off = false;
    (async () => {
      const ids = await escrow.recentIds(40);
      const res = (await Promise.all(ids.map((i) => escrow.get(i).catch(() => null)))).filter(Boolean) as S.Commission[];
      const minec = res.filter((c) => mine.includes(c.collector) || mine.includes(c.artist));
      const withSlug = await Promise.all(minec.map(async (c) => ({ ...c, slug: (await API.byAddress(c.artist))?.slug || (c.artist === KATHO.address ? KATHO_SLUG : undefined) })));
      if (!off) setItems(withSlug);
    })().catch(() => setItems([]));
    return () => { off = true; };
  }, [tick, mine.join()]);
  const sent = (items || []).filter((c) => mine.includes(c.collector));
  const received = (items || []).filter((c) => mine.includes(c.artist));
  useEffect(() => {
    if (!items || tabInit.current) return;
    tabInit.current = true;
    if (sent.length === 0 && received.length > 0) setTab("received");
  }, [items, sent.length, received.length]);
  const shown = tab === "sent" ? sent : received;
  const ticketHref = (c: S.Commission & { slug?: string }) => `${c.slug ? `/@${c.slug}` : "/@kathonejo"}#/encargo/${c.id}`;
  const feed = (f?.profiles || []).flatMap((p) => p.works.slice(0, 2).map((w) => ({ p, w })));
  return (
    <>
      <section className="hero create-hero">
        <div className="sun" aria-hidden /><div className="band" aria-hidden /><div className="star" aria-hidden>★</div>
        <h1 className="h1-sm">{t.myCommissions}</h1>
        <p className="claim">{t.networkText}</p>
      </section>
      <section className="block">
        <div className="switch mine-tabs" role="tablist" aria-label={t.myCommissions}>
          <button type="button" role="tab" aria-selected={tab === "sent"} className={tab === "sent" ? "on" : ""} onClick={() => setTab("sent")}>{t.mineTabSent}{items ? ` · ${sent.length}` : ""}</button>
          <button type="button" role="tab" aria-selected={tab === "received"} className={tab === "received" ? "on" : ""} onClick={() => setTab("received")}>{t.mineTabReceived}{items ? ` · ${received.length}` : ""}</button>
        </div>
        {!signer ? <div className="enter"><p>{t.enterToSeeMine}</p><button className="btn ink" onClick={() => setEnterOpen(true)}>{t.login}</button></div>
          : items === null ? <p className="mono">{t.loading}</p>
          : shown.length === 0 ? <p className="empty-mine">{tab === "sent" ? t.noCommissionsYet : t.noReceivedYet}</p>
          : <ul className="envelopes">{shown.map((c) => (
            <li key={c.id}><a href={ticketHref(c)}>
              <span className="mono small">N.º {pad(c.id)}</span>
              <b>{c.title}</b>
              <span className="small">{tab === "sent" ? <>{t.to} {nameOf(c.artist) === t.aCollector && c.slug ? `@${c.slug}` : nameOf(c.artist)}</> : <>{t.from} {nameOf(c.collector)}</>} · <Price usdc={S.fromUnits(c.total)} lang={t === DICTS.en ? "en" : "es"} /></span>
              <span className="small mono">{t.msProgress(Number(c.released * 100n / (c.total || 1n)))}</span>
              <span className={`stamp s${c.status}`}>{commissionStatusLabel(c.status, commissionRole(mine, c), artistHandle(c.slug, nameOf(c.artist) === t.aCollector ? t.artist : nameOf(c.artist)), t === DICTS.en ? "en" : "es")}</span>
            </a></li>))}</ul>}
      </section>
      <section className="block">
        <h2 className="h">{t.followedArtists}</h2>
        {!f?.session ? <div className="enter"><p>{t.signToFollow}</p>{signer && <button className="btn" disabled={!!busy} onClick={signIn}>{t.signIn}</button>}</div>
          : !f.profiles?.length ? <p>{t.noFollowsYet}</p>
          : <><div className="artist-cards">{f.profiles.map((p) => <ArtistCard key={p.slug} p={p} {...ctx} />)}</div>
            {feed.length > 0 && <><h3 className="h small-h">{t.feedTitle}</h3>
              <div className="gallery">{feed.map(({ p, w }) => (
                <a key={p.slug + w.src} className="work gallery-work" href={`/@${p.slug}`}><SafeImg src={w.src} alt={w.title} loading="lazy" /><span className="cap">{w.title} · <b>{p.name}</b></span></a>))}</div></>}</>}
      </section>
      <section className="block">
        <h2 className="h">{t.discover}</h2>
        <div className="artist-cards">{(dir || []).filter((p) => !f?.slugs.includes(p.slug)).map((p) => <ArtistCard key={p.slug} p={p} {...ctx} />)}</div>
        <p><a className="chip" href="/artistas">{t.landSeeAll}</a></p>
      </section>
    </>
  );
}
function ArtistCard(props: any) {
  const { p, t } = props;
  const rate = useRate();
  const types = p.types.map((x: any) => withRate(x, rate));
  const from = types.length ? Math.min(...types.map((x: any) => x.priceUsdc)) : null;
  return (
    <div className="acard">
      <a href={`/@${p.slug}`} className="acard-top">
        {p.avatar ? <SafeImg className="avatar mini" src={p.avatar} alt="" fallback={<span className="avatar mini initial" aria-hidden>{p.name.charAt(0)}</span>} /> : <span className="avatar mini initial" aria-hidden>{p.name.charAt(0)}</span>}
        <span><b>{p.name}</b><span className="small">{[p.tagline, p.place].filter(Boolean).join(" · ")}</span></span>
      </a>
      <div className="row">
        <a className="chip" href={profilePath(p.slug, "commissions", t === DICTS.en ? "en" : "es")}>{from !== null ? <>{t === DICTS.en ? "Commission from " : "Encargar desde "}<Price offer={types.find((x: any) => x.priceUsdc === from)} lang={t === DICTS.en ? "en" : "es"} /></> : t.commissionCta}</a>
        <FollowButton {...props} slug={p.slug} />
      </div>
    </div>
  );
}

const visitSeed = () => { try { let v = sessionStorage.getItem("cename.dirSeed"); if (!v) { v = Math.random().toString(36).slice(2); sessionStorage.setItem("cename.dirSeed", v); } return v; } catch { return "0"; } };
function useDirectory(): { cards: DirCard[] | null; failed: boolean } {
  const [cards, setCards] = useState<DirCard[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { API.directory().then((c) => setCards(orderCards(c, visitSeed()))).catch(() => { setFailed(true); setCards([]); }); }, []);
  return { cards, failed };
}

function DirCardView({ c, t, lang }: { c: DirCard; t: T; lang: Lang }) {
  const rate = useRate();
  const types = c.types.map((x) => withRate(x, rate));
  const cover = coverOf(c), lowest = types.length ? types.reduce((m, x) => (x.priceUsdc < m.priceUsdc ? x : m), types[0]) : null;
  const from = lowest ? lowest.priceUsdc : null;
  return (
    <a className="dcard" href={`/@${c.slug}`}>
      {cover ? <SafeImg className="dcard-cover" src={cover} alt="" loading="lazy" fallback={<span className="dcard-cover none" aria-hidden>{c.name.charAt(0)}</span>} /> : <span className="dcard-cover none" aria-hidden>{c.name.charAt(0)}</span>}
      <span className="dcard-body">
        <span className="dcard-who">
          {c.avatar ? <SafeImg className="avatar mini" src={c.avatar} alt="" loading="lazy" fallback={<span className="avatar mini initial" aria-hidden>{c.name.charAt(0)}</span>} /> : <span className="avatar mini initial" aria-hidden>{c.name.charAt(0)}</span>}
          <span><b>{c.name}</b><span className="small">{[c.tagline, c.place].filter(Boolean).join(" · ")}</span></span>
        </span>
        {c.kinds.length > 0 && <span className="dcard-kinds">{c.kinds.map((k) => <span key={k} className="tag">{kindLabel(k, lang)}</span>)}</span>}
        {lowest && <span className="dcard-from">{lang === "en" ? "from " : "desde "}<Price offer={lowest} lang={lang} /></span>}
      </span>
    </a>
  );
}

function Directory({ t, lang }: any) {
  LOCALE = lang === "en" ? "en-US" : "es-AR";
  const { cards, failed } = useDirectory();
  const init = new URLSearchParams(location.search);
  const [q, setQ] = useState(init.get("q") || "");
  const [kind, setKind] = useState<string | null>(init.get("tipo"));
  useEffect(() => { document.title = lang === "en" ? "Artists · CENAME" : "Artistas · CENAME"; }, [lang]);
  useEffect(() => {
    const u = new URL(location.href);
    q.trim() ? u.searchParams.set("q", q.trim()) : u.searchParams.delete("q");
    kind ? u.searchParams.set("tipo", kind) : u.searchParams.delete("tipo");
    history.replaceState(null, "", u.pathname + u.search + u.hash);
  }, [q, kind]);
  const kinds = useMemo(() => kindsInUse(cards || []), [cards]);
  const shown = useMemo(() => filterCards(cards || [], q, kind), [cards, q, kind]);
  const clear = () => { setQ(""); setKind(null); };
  return (
    <>
      <section className="sheet dir-head">
        <h1 className="h">{t.dirTitle}</h1>
        <input className="dir-search" type="search" enterKeyHint="search" autoComplete="off" aria-label={t.dirSearchLabel} placeholder={t.dirSearch} value={q} onChange={(e) => setQ(e.target.value)} />
        {kinds.length > 0 && (
          <div className="dir-chips" role="group" aria-label={t.dirKindsLabel}>
            <button type="button" className="chip" aria-pressed={!kind} onClick={() => setKind(null)}>{t.dirAll}</button>
            {kinds.map((k) => <button key={k.id} type="button" className="chip" aria-pressed={kind === k.id} onClick={() => setKind(kind === k.id ? null : k.id)}>{kindLabel(k.id, lang)}</button>)}
          </div>
        )}
      </section>
      <section className="block dir-list">
        {cards === null ? <p className="mono">{t.loading}</p>
          : failed ? <p className="mono">{t.dirLoadFail}</p>
          : !cards.length ? <div className="dir-empty"><h2 className="h">{t.dirEmptyH}</h2></div>
          : (<>
            {shown.length ? <div className="dir-grid">{shown.map((c) => <DirCardView key={c.slug} c={c} t={t} lang={lang} />)}</div>
              : <div className="dir-empty"><p>{t.dirNoMatch}</p><button type="button" className="chip" onClick={clear}>{t.dirClear}</button></div>}
          </>)}
        <div className="dir-join">
          <div><h2 className="h">{t.dirJoinH}</h2><p>{t.dirJoinP}</p></div>
          <a className="btn ink" href="/crear?artista=1">{t.landCtaArtist}</a>
        </div>
      </section>
    </>
  );
}

function FeaturedArtists({ t, lang }: { t: T; lang: Lang }) {
  const { cards } = useDirectory();
  const some = (cards || []).slice(0, 3);
  if (!some.length) return null;
  return (
    <section className="land-band featured">
      <p className="label">{t.landFeatured}</p>
      <div className="dir-grid strip">{some.map((c) => <DirCardView key={c.slug} c={c} t={t} lang={lang} />)}</div>
      <a className="btn wide" href="/artistas">{t.landSeeAll}</a>
    </section>
  );
}

function KindsFields({ t, lang, d, set }: any) {
  const on: string[] = d.kinds || [];
  const toggle = (id: string) => set({ kinds: on.includes(id) ? on.filter((k) => k !== id) : on.length >= MAX_KINDS ? on : [...on, id] });
  const shown = on.length ? on : kindsOf(d);
  return (
    <fieldset className="plain kinds-edit" data-path="kinds">
      <legend>{t.kindsH}</legend>
      <p className="small hint">{t.kindsHint}</p>
      <div className="dir-chips">
        {KINDS.map((k) => <button key={k.id} type="button" className={`chip${!on.length && shown.includes(k.id) ? " auto" : ""}`} aria-pressed={on.includes(k.id)} disabled={!on.includes(k.id) && on.length >= MAX_KINDS} title={on.length >= MAX_KINDS && !on.includes(k.id) ? t.kindsMax : undefined} onClick={() => toggle(k.id)}>{k[lang as "es" | "en"]}</button>)}
      </div>
    </fieldset>
  );
}

function LongPage({ page, t }: { page: Page; t: T }) {
  useEffect(() => { document.title = `${page.title} · CENAME`; }, [page.title]);
  return (
    <>
      <a className="back" href="/">{t.back}</a>
      <article className="sheet longpage">
        <h1 className="h">{page.title}</h1>
        <p className="lede-big">{page.lede}</p>
        {page.secs.map((sec) => (
          <section key={sec.h} className="term">
            <h2>{sec.h}</h2>
            {sec.p.map((x) => <p key={x}>{x}</p>)}
            {sec.src && <p className="small src">{t.sources}: {sec.src.map((x, i) => <span key={x.url}>{i ? " · " : ""}<a href={x.url} target="_blank" rel="noreferrer">{x.label} ↗</a></span>)}</p>}
          </section>
        ))}
        <p className="disclaimer">{page.note}</p>
      </article>
    </>
  );
}
const DndaManual = ({ t }: any) => <LongPage t={t} page={DNDA[t === DICTS.en ? "en" : "es"]} />;
function Tokenization({ t, embedded }: any) {
  const page = TOKEN[t === DICTS.en ? "en" : "es"];
  useEffect(() => { document.title = `${page.title} · CENAME`; }, [page.title]);
  const legal = (paras: string[], src?: { label: string; url: string }[]) => (
    <details className="legal-ver">
      <summary>{t.legalVersion}</summary>
      <div className="acc-legal">
        {paras.map((x) => <p key={x}>{x}</p>)}
        {src && <p className="small src">{t.sources}: {src.map((x, i) => <span key={x.url}>{i ? " · " : ""}<a href={x.url} target="_blank" rel="noreferrer">{x.label} ↗</a></span>)}</p>}
      </div>
    </details>
  );
  return (
    <>
      {!embedded && <a className="back" href="/">{t.back}</a>}
      <article className="sheet longpage token-page">
        <h1 className="h">{page.title}</h1>
        <p className="lede-plain">{page.ledePlain || page.lede}</p>
        <p className="lede-plain token-payment">{t === DICTS.en
          ? "The USDC payment stays in a contract on Stellar and is released in stages directly to the person who created the work. This currently runs on the test network, and the changes to accounts and payments will be made before moving to mainnet."
          : "El pago en USDC queda en un contrato en Stellar y se libera por etapas directo a quien creó la obra. Hoy esto funciona en la red de prueba, y los cambios en las cuentas y los pagos se hacen antes de pasar a mainnet."}</p>
        {page.ledePlain && legal([page.lede])}
        {page.secs.map((sec) => (
          <details key={sec.h} className="acc">
            <summary>{sec.h}</summary>
            <div className="acc-body">
              {(sec.plain || sec.p).map((x) => <p key={x}>{x}</p>)}
              {sec.plain && legal(sec.p, sec.src)}
              {!sec.plain && sec.src && <p className="small src">{t.sources}: {sec.src.map((x, i) => <span key={x.url}>{i ? " · " : ""}<a href={x.url} target="_blank" rel="noreferrer">{x.label} ↗</a></span>)}</p>}
            </div>
          </details>
        ))}
        <p className="disclaimer small">{page.note}</p>
      </article>
    </>
  );
}

function CertTip({ t }: any) { return <Tip t={t} id="cert-tip" label={t.certWord} text={t.certTip} link={["/tokenizacion", t.tokenLink]} />; }
function Tip({ id, label, text, link }: { t: T; id: string; label: string; text: string; link?: [string, string] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const d = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", d); document.addEventListener("keydown", k);
    return () => { document.removeEventListener("pointerdown", d); document.removeEventListener("keydown", k); };
  }, [open]);
  return (
    <span className={`tip${open ? " open" : ""}`} ref={ref}>
      <button type="button" className="tip-btn" aria-expanded={open} aria-describedby={id} onClick={() => setOpen(!open)}>{label}<span aria-hidden>ⓘ</span></button>
      <span className="tip-box" id={id} role="tooltip">{text} {link && <a href={link[0]}>{link[1]} →</a>}</span>
    </span>
  );
}

function AfterLogin({ t, onCreate, onExplore }: { t: any; onCreate: () => void; onExplore: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onExplore();
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [onExplore]);
  return (
    <div className="modal-veil" onClick={(e) => e.target === e.currentTarget && onExplore()}>
      <div className="modal login after-login" role="dialog" aria-modal="true" aria-labelledby="after-login-title">
        <button className="x" onClick={onExplore} aria-label={t.close}>×</button>
        <h2 className="h" id="after-login-title">{t.afterGoogleH}</h2>
        <p className="lede">{t.afterGoogleLede}</p>
        <div className="cta-row">
          <button type="button" className="btn ink" onClick={onCreate}>{t.createProfile}</button>
          <button type="button" className="btn" onClick={onExplore}>{t.keepExploring}</button>
        </div>
      </div>
    </div>
  );
}

function LoginModal({ t, busy, onClose, loginPassword, loginGoogle, loginFreighter, loginKit, loginPasskey, signer, signIn, run, toast, clearToast }: any) {
  const [step, setStep] = useState<"pick" | "mail" | "wallet">("pick");
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [u, setU] = useState("");
  const [pw, setPw] = useState("");
  const [gid, setGid] = useState<string | null | undefined>(undefined);
  const [pk, setPk] = useState(false);
  const [local, setLocal] = useState("");
  useEffect(() => { API.config().then((c: any) => { setGid(c.google); setPk(!!c.passkeys); }).catch(() => setGid(null)); clearToast(); }, []);
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && onClose(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, []);
  const goStep = (next: "pick" | "mail" | "wallet") => { setStep(next); setLocal(""); clearToast(); };
  const submit = (e: React.FormEvent) => {
    e.preventDefault(); clearToast(); setLocal("");
    const user = u.trim().toLowerCase();
    const okUser = /^[a-z0-9_.]{3,32}$/.test(user) || /^[^\s@]{1,64}@[^\s@]{1,120}\.[^\s@]{2,24}$/.test(user);
    if (!okUser || pw.length < 8) return setLocal(t.errors.bad_credentials_format);
    loginPassword(user, pw, mode);
  };
  const err = local || (toast?.err ? toast.msg : "");
  const keepVisible = (e: React.FocusEvent<HTMLInputElement>) => {
    const el = e.currentTarget;
    setTimeout(() => el.scrollIntoView({ block: "center", behavior: "smooth" }), 80);
  };
  const title = step === "pick" ? t.login : step === "mail" ? (mode === "signup" ? t.signUpTitle : t.loginOptMail) : t.loginOptWallet;
  return (
    <div className="modal-veil" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal login" role="dialog" aria-modal="true" aria-labelledby="login-title" data-testid="login-modal">
        <div className="login-head">
          {step !== "pick" && <button type="button" className="login-back" data-testid="login-back" aria-label={t.loginBack} onClick={() => goStep("pick")}>←</button>}
          <h2 className="h" id="login-title">{title}</h2>
          <button type="button" className="x" onClick={onClose} aria-label={t.close}>×</button>
        </div>
        {step === "pick" && (
          <div className="login-choices" data-testid="login-step-pick">
            {gid ? <GoogleButton t={t} run={run} onCredential={loginGoogle} quiet /> : <button type="button" className="btn wide login-opt-btn" disabled>Google</button>}
            <button type="button" className="btn wide login-opt-btn" data-testid="login-opt-mail" disabled={!!busy} onClick={() => goStep("mail")}>{t.loginOptMail}</button>
            <button type="button" className="btn wide login-opt-btn" data-testid="login-opt-wallet" disabled={!!busy} onClick={() => goStep("wallet")}>{t.loginOptWallet}</button>
            {err && <p className="login-err" role="alert">{err}</p>}
            {busy && <p className="login-busy" role="status"><span className="dots" />{busy}</p>}
          </div>
        )}
        {step === "mail" && (
          <div className="login-sub" data-testid="login-step-mail">
            <form className="login-form" onSubmit={submit} noValidate>
              <input aria-label={t.mailOrUser} placeholder={t.mailOrUser} inputMode="email" autoComplete="username" autoCapitalize="none" value={u} onChange={(e) => setU(e.target.value)} onFocus={keepVisible} />
              <input aria-label={t.password} placeholder={t.password} type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} value={pw} onChange={(e) => setPw(e.target.value)} onFocus={keepVisible} />
              {err && <p className="login-err" role="alert">{err}</p>}
              {busy && <p className="login-busy" role="status"><span className="dots" />{busy}</p>}
              <button className="btn ink wide" disabled={!!busy}>{mode === "signup" ? t.signUpBtn : t.login}</button>
            </form>
            <p className="small login-foot">
              {mode === "signin"
                ? <>{t.noAccount} <button type="button" className="link" data-testid="login-mode-toggle" onClick={() => { setMode("signup"); setLocal(""); clearToast(); }}>{t.signUpTitle}</button></>
                : <>{t.haveAccountQ} <button type="button" className="link" data-testid="login-mode-toggle" onClick={() => { setMode("signin"); setLocal(""); clearToast(); }}>{t.login}</button></>}
            </p>
          </div>
        )}
        {step === "wallet" && (
          <div className="wallet-opts" data-testid="login-step-wallet">
            <button type="button" className="btn wide login-wallet-btn" data-testid="login-wallet-varial" disabled={!!busy} onClick={loginFreighter}><img src={varialIcon} alt="" width="20" height="20" /><span>Varial</span></button>
            <button type="button" className="btn wide login-wallet-btn" data-testid="login-wallet-metamask" disabled={!!busy} onClick={loginKit}><img src={metamaskIcon} alt="" width="20" height="20" /><span>MetaMask</span></button>
            {pk && <>
              <button type="button" className="btn wide" data-testid="login-passkey-enter" disabled={!!busy} onClick={() => loginPasskey(false)}>{t.passkeyEnter}</button>
              <button type="button" className="btn wide" data-testid="login-passkey-create" disabled={!!busy} onClick={() => loginPasskey(true)}>{t.passkeyCreate}</button>
              <p className="passkey-note">{t.passkeyNote}</p>
            </>}
            {signer?.kind === "local" && <button type="button" className="btn wide" disabled={!!busy} onClick={signIn}>{t.signIn}</button>}
            {err && <p className="login-err" role="alert">{err}</p>}
            {busy && <p className="login-busy" role="status"><span className="dots" />{busy}</p>}
          </div>
        )}
      </div>
    </div>
  );
}

function Settings(ctx: any) {
  const { t, me, signer, demo, signOut, tick, prepare, busy } = ctx;
  const s = me.session;
  const kind = s?.kind === "google" || s?.kind === "password" ? s.kind : s?.kind === "passkey" ? "passkey" : s ? "wallet" : demo ? "demo" : "none";
  const [bal, setBal] = useState<number | null | undefined>(undefined);
  useEffect(() => { if (signer) S.usdcBalance(signer.address).then(setBal); }, [signer?.address, tick]);
  return (
    <section className="sheet settings">
      <p className="label">{t.setTitle}</p>
      <h2 className="h">{t.setTitle}</h2>
      <p className="small">{t.setLede}</p>
      <h3>{t.setAccountH}</h3>
      <p>{t.setKind[kind]}</p>
      {(kind === "google" || kind === "password") && <MigratePasskey t={t} />}
      {s && <p>{selfName(me, signer)}</p>}
      {signer && (
        <dl className="kv">
          <div><dt>{t.balanceLabel}</dt><dd>{bal === undefined ? "…" : bal === null || bal === -1 ? t.noUsdc : money(bal)}</dd></div>
          <div><dt>{t.setNetwork}</dt><dd>{t.setNetworkName}</dd></div>
        </dl>
      )}
      <details className="tech-details">
        <summary>{t.techDetails}</summary>
        {signer ? (
          <dl className="kv tech-kv">
            <div><dt>{t.balanceLabel}</dt><dd>{bal === undefined ? "…" : bal === null || bal === -1 ? t.noUsdc : `${fmt(bal)} USDC`}</dd></div>
            <div><dt>{t.setWallet}</dt><dd className="mono wrap">{signer.address} <a href={accLink(signer.address)} target="_blank" rel="noreferrer">{t.setExplorer}</a></dd></div>
            <div><dt>{t.setNetwork}</dt><dd>{t.setNetworkName}</dd></div>
            <div><dt>{t.setContract}</dt><dd className="mono wrap">{CONTRACT_ID} <a href={accLink(CONTRACT_ID)} target="_blank" rel="noreferrer">{t.setExplorer}</a></dd></div>
          </dl>
        ) : (
          <dl className="kv tech-kv">
            <div><dt>{t.setNetwork}</dt><dd>{t.setNetworkName}</dd></div>
            <div><dt>{t.setContract}</dt><dd className="mono wrap">{CONTRACT_ID} <a href={accLink(CONTRACT_ID)} target="_blank" rel="noreferrer">{t.setExplorer}</a></dd></div>
          </dl>
        )}
      </details>
      <CashOut {...ctx} />
      <h3>{t.setMoneyH}</h3>
      <p>{t.setMoney}</p>
      <div id="dinero" className="ramps">
        <h3>{t.rampsH}</h3>
        <p>{t.rampsLede}</p>
        {signer && <button className="btn ink wide faucet-btn" disabled={!!busy} onClick={prepare}>{t.addTestFunds}</button>}
        {signer && <p className="small">{t.testFaucetHint}</p>}
        <p className="label">{t.withdrawBank}</p>
        <SoonList items={RAMPS} tag={t.moneySoon} hints={t} />
      </div>
      <Notifications {...ctx} />
      <ContactEmailField {...ctx} />
      <InstallApp t={t} />
      {s && <button className="btn" onClick={signOut}>{t.setLogout}</button>}
    </section>
  );
}

function InstallApp({ t }: any) {
  const [ev, setEv] = useState<any>((window as any).__installPrompt || null);
  useEffect(() => { const f = (e: any) => { e.preventDefault(); (window as any).__installPrompt = e; setEv(e); }; addEventListener("beforeinstallprompt", f); return () => removeEventListener("beforeinstallprompt", f); }, []);
  if (!ev) return null;
  return <p><button className="btn" onClick={() => { ev.prompt(); setEv(null); }}>{t.installApp}</button></p>;
}

const b64u = (s: string) => { const p = s.replace(/-/g, "+").replace(/_/g, "/"); const r = atob(p + "=".repeat((4 - (p.length % 4)) % 4)); return Uint8Array.from(r, (c) => c.charCodeAt(0)); };
function ContactEmailField({ t, lang, me, compact }: any) {
  const [email, setEmail] = useState("");
  const [saved, setSaved] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const kind = me?.session?.kind;
  const show = !!me?.session?.address && kind !== "google";
  useEffect(() => { if (show) API.getContactEmail().then((c) => { setEmail(c.email); setSaved(c.email); }).catch(() => {}); }, [show]);
  if (!show) return null;
  const save = async () => {
    setErr(""); setMsg("");
    const v = email.trim();
    if (v && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) { setErr(t.ceInvalid); return; }
    try { const c = await API.setContactEmail({ email: v, emailOn: !!v, lang }); setSaved(c.email); setMsg(v ? t.ceSaved : t.ceRemoved); }
    catch { setErr(t.ceInvalid); }
  };
  return (
    <div className={"contact-email" + (compact ? " compact" : "")}>
      <label htmlFor={compact ? "ce-order" : "ce-settings"}>{t.ceLabel}</label>
      <div className="contact-email-row">
        <input id={compact ? "ce-order" : "ce-settings"} type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => { setEmail(e.target.value); setMsg(""); setErr(""); }} onFocus={(e) => setTimeout(() => e.target.scrollIntoView({ block: "center", behavior: "smooth" }), 250)} />
        {!compact || email.trim() !== (saved || "") ? <button type="button" className="btn" onClick={save}>{t.ceSave}</button> : null}
      </div>
      {err && <p className="fx-err" role="alert">{err}</p>}
      {msg && <p className="contact-email-ok" role="status">{msg}</p>}
    </div>
  );
}

function Notifications({ t, me, run, setToast, busy }: any) {
  const [n, setN] = useState<API.Notif | null>(null);
  const [cfg, setCfg] = useState<{ email: boolean; vapid: string | null } | null>(null);
  const [email, setEmail] = useState(""); const [on, setOn] = useState(false);
  const [pushOn, setPushOn] = useState(false);
  useEffect(() => { API.config().then((c) => setCfg({ email: c.email, vapid: c.vapid })).catch(() => {}); }, []);
  useEffect(() => { if (me.profile) API.getNotif().then((x) => { setN(x); setEmail(x.email); setOn(x.emailOn); }).catch(() => {}); }, [me.profile?.slug]);
  useEffect(() => {
    if (!me.session?.address) return setPushOn(false);
    API.getInbox().then((b) => setPushOn(b.push > 0 && typeof Notification !== "undefined" && Notification.permission === "granted")).catch(() => {});
  }, [me.session?.address]);
  if (!me.session) return null;
  const pushOk = "serviceWorker" in navigator && "PushManager" in window && !!cfg?.vapid;
  const togglePush = (want: boolean) => run("…", async () => {
    if (!want) {
      const reg = await navigator.serviceWorker.ready;
      await (await reg.pushManager.getSubscription())?.unsubscribe();
      setPushOn(false);
      return;
    }
    if (Notification.permission === "denied") throw new Error(t.notifPushDenied);
    if ((await Notification.requestPermission()) !== "granted") throw new Error(t.notifPushDenied);
    const reg = await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(cfg!.vapid!) }));
    await API.pushSubscribe(sub.toJSON());
    setPushOn(true);
    setToast({ msg: t.notifPushDone });
  });
  return (
    <div className="notif">
      <h3>{t.notifH}</h3>
      {me.profile ? (<>
        <label className="check"><input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} /> {t.notifEmail}</label>
        {on && <label>{t.notifEmailField}<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tu@mail.com" /></label>}
        <button className="btn" disabled={!!busy || !n} onClick={() => run("…", async () => { setN(await API.setNotif({ email, emailOn: on })); setToast({ msg: t.notifSaved }); })}>{t.notifSave}</button>
        {cfg && !cfg.email && on && <p className="small hint">{t.notifEmailOff}</p>}
      </>) : <p className="small">{t.notifNeedProfile}</p>}
      <label className="check"><input type="checkbox" checked={pushOn} disabled={!pushOk || !!busy} onChange={(e) => togglePush(e.target.checked)} /> {t.notifPushPhone}</label>
      {pushOk ? <p className="small">{t.notifPushPhoneHint}</p> : <p className="small hint">{t.notifPushNo}</p>}
    </div>
  );
}

function fitLandingHero(root: HTMLElement) {
  const h1 = root.querySelector("h1") as HTMLElement | null;
  const claim = root.querySelector(".claim") as HTMLElement | null;
  const cta = root.querySelector(".cta-row") as HTMLElement | null;
  if (!h1 || !claim) return;
  const header = document.querySelector("header.top") as HTMLElement | null;
  const topH = header ? Math.round(header.getBoundingClientRect().bottom) : 57;
  root.style.setProperty("--top-h", `${topH}px`);
  const avail = window.innerHeight - topH;
  const cs = getComputedStyle(root);
  const pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
  const budget = Math.max(120, avail - pad);
  const sideBySide = getComputedStyle(root).display === "grid" && root.clientWidth >= 860;
  const box = (el: HTMLElement) => {
    const s = getComputedStyle(el);
    return el.offsetHeight + parseFloat(s.marginTop) + parseFloat(s.marginBottom);
  };
  const apply = (fs: number) => {
    h1.style.fontSize = `${fs}px`;
    claim.style.fontSize = `${Math.max(16, Math.min(28, Math.round(fs * 0.125)))}px`;
  };
  const overflowX = () => h1.scrollWidth > Math.ceil(h1.clientWidth) + 1 || h1.scrollWidth > root.clientWidth + 1;
  const fits = (fs: number, withCta: boolean) => {
    apply(fs);
    if (overflowX()) return false;
    const body = sideBySide ? Math.max(box(h1), box(claim)) : box(h1) + box(claim);
    return body + (withCta && cta ? box(cta) : 0) <= budget;
  };
  const search = (withCta: boolean) => {
    let lo = 36, hi = Math.min(320, Math.floor(budget * 0.55)), best = 36;
    if (!fits(lo, withCta)) return null;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (fits(mid, withCta)) { best = mid; lo = mid + 1; } else hi = mid - 1;
    }
    apply(best);
    return best;
  };
  if (search(true) == null) search(false);
}

function Landing(ctx: any) {
  const { t, lang } = ctx;
  useEffect(() => { document.title = t.landTitle; }, [t]);
  return (
    <div className="land">
      <section className="land-hero">
        <div className="land-hero-copy">
          <h1>{t.landHero1}<br />{t.landHero2}<br /><em>{t.landHero3}</em></h1>
          <div className="land-hero-actions">
            <a className="btn ink" href={EXPLORE}>{t.landExploreCta} <span aria-hidden>→</span></a>
            <a className="ex-arrow under" href="#como-funciona">{t.howNav}</a>
          </div>
        </div>
        <figure className="land-hero-art">
          <a href="/@kathonejo"><SafeImg src="/katho/conejos-rojos.webp" alt={lang === "en" ? "Work by Kathonejo" : "Obra de Kathonejo"} width={900} height={1100} decoding="async" /></a>
        </figure>
      </section>
      <CategoryIndex lang={lang} />
      <MarketStrip t={t} lang={lang} />
      <LandDemo t={t} lang={lang} />
      <LandingSteps lang={lang} title={t.landHowH} />
      <section className="land-join">
        <h2>{t.landJoinH}<br />{t.landJoinH2}</h2>
        <a className="ex-arrow under" href="/crear?artista=1">{t.landCtaArtist} <span aria-hidden>→</span></a>
      </section>
    </div>
  );
}

type CcMode = "es" | "en" | "off";

function LandDemo({ t, lang }: { t: T; lang: Lang }) {
  const [cc, setCc] = useState<CcMode>(lang);
  const [play, setPlay] = useState(false);
  useEffect(() => { setCc(lang); }, [lang]);
  const src = useMemo(() => {
    const q = new URLSearchParams({ rel: "0", modestbranding: "1", hl: cc === "off" ? lang : cc });
    q.set("autoplay", "1");
    if (cc === "off") q.set("cc_load_policy", "0");
    else {
      q.set("cc_load_policy", "1");
      q.set("cc_lang_pref", cc);
    }
    return `https://www.youtube.com/embed/${DEMO_VIDEO_YT_ID}?${q}`;
  }, [cc, lang]);
  return (
    <section className="land-band land-demo">
      <div className="land-demo-head">
        <div>
          <h2 className="h">{t.landDemoH}</h2>
        </div>
        <div className="land-demo-cc" role="group" aria-label={t.landDemoCc}>
          <span className="land-demo-cc-label">{t.landDemoCc}</span>
          {(["es", "en", "off"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              className="land-demo-cc-btn"
              aria-pressed={cc === mode}
              onClick={() => setCc(mode)}
            >
              {mode === "off" ? t.landDemoCcOff : mode.toUpperCase()}
            </button>
          ))}
        </div>
      </div>
      <div className="land-demo-frame">
        {play ? <iframe
          key={src}
          src={src}
          title={t.landDemoH}
          loading="lazy"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        /> : (
          <button type="button" className="land-demo-poster" onClick={() => setPlay(true)} aria-label={t.landDemoPlay}>
            <SafeImg src="/video/demo-poster.webp" alt="" width={1280} height={720} loading="lazy" decoding="async" />
            <span className="land-demo-play" aria-hidden="true" />
          </button>
        )}
      </div>
      <p className="small land-demo-cc-note">{t.landDemoCcNote}</p>
      <p className="small"><a href={DEMO_VIDEO_YOUTUBE} target="_blank" rel="noreferrer">{t.landDemoYt} ↗</a></p>
    </section>
  );
}

function CopyFields({ t, d, set }: any) {
  const v: Record<string, string> = d.copy || {};
  const up = (k: string, x: string) => { const n = { ...v, [k]: x }; if (!x.trim()) delete n[k]; set({ copy: n }); };
  return (
    <fieldset className="plain copy-fields">
      <legend className="label">{t.copyH}</legend>
      <p className="small hint">{t.copyHint}</p>
      {COPY_KEYS.map((k) => (
        <label key={k}>{t.copyLabels[k]}
          {k === "commissionLede" || k === "donateText"
            ? <textarea data-path={`copy.${k}`} rows={3} maxLength={LIMITS.copyLong} value={v[k] || ""} placeholder={t.pcopy[k]} onChange={(e) => up(k, e.target.value)} />
            : <input data-path={`copy.${k}`} maxLength={LIMITS.copyShort} value={v[k] || ""} placeholder={t.pcopy[k]} onChange={(e) => up(k, e.target.value)} />}
        </label>
      ))}
    </fieldset>
  );
}

function MigratePasskey({ t }: { t: T }) {
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);
  useEffect(() => { API.config().then((c: any) => setOn(!!c.passkeys)).catch(() => {}); }, []);
  if (!on) return null;
  const go = async () => {
    setBusy(true); setErr("");
    try { await PK.migrateToPasskey(); setDone(true); setTimeout(() => location.reload(), 800); }
    catch (e: any) { setErr(String(e?.message || e)); }
    setBusy(false);
  };
  return (
    <div className="passkey-migrate">
      <button type="button" className="btn" disabled={busy || done} onClick={go}>{t.passkeyMigrate}</button>
      {done && <p role="status">{t.passkeyMigrated}</p>}
      {err && <p className="login-err" role="alert">{err}</p>}
    </div>
  );
}
