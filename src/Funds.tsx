import { useEffect, useState } from "react";
import * as S from "./stellar";
import * as API from "./api";
import { escrow } from "./escrow";
import { KATHO, KATHO_SLUG } from "./artist";
import { NETWORK, accLink } from "./config";
import { DICTS, type T } from "./i18n";
import { filterRows, fundRows, summarize, type FundFilter, type FundRow } from "./funds";

let LOCALE = "es-AR";
const fmt = (n: number) => n.toLocaleString(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (n: number) => (LOCALE === "en-US" ? `$${fmt(n)}` : `US$ ${fmt(n)}`);
const usd = (u: bigint) => money(S.fromUnits(u));
const fecha = (s: number) => new Date(s * 1000).toLocaleDateString(LOCALE, { day: "numeric", month: "short", year: "numeric" });

function stateText(r: FundRow, t: T) {
  if (r.state === "active") return `${t.fundsActive} · ${t.fundsStages(r.stages)}`;
  if (r.state === "review") return t.fundsReview;
  if (r.state === "done") return t.fundsDone;
  if (r.state === "refunded") return t.fundsRefunded;
  return t.fundsPending;
}

export function Funds({ t, lang, signer, mine, tick, me, busy, setEnterOpen, meLoaded }: any) {
  LOCALE = lang === "en" ? "en-US" : "es-AR";
  const [bal, setBal] = useState<number | null | undefined>(undefined);
  const [xlm, setXlm] = useState<number | null>(null);
  const [rows, setRows] = useState<FundRow[] | null>(null);
  const [filter, setFilter] = useState<FundFilter>("all");
  const [faucet, setFaucet] = useState<{ busy?: boolean; text?: string; err?: boolean } | null>(null);
  const [copied, setCopied] = useState(false);
  const [localTick, setLocalTick] = useState(0);
  const logged = !!signer;

  useEffect(() => { document.title = `${t.fundsTitle} · CENAME`; window.scrollTo({ top: 0, left: 0, behavior: "instant" }); }, [t]);
  useEffect(() => {
    if (!signer) { setBal(undefined); setXlm(null); return; }
    let off = false;
    S.usdcBalance(signer.address).then((b) => { if (!off) setBal(b); });
    if (signer.address.startsWith("C")) S.sacBalance(S.NATIVE_SAC, signer.address).then((b) => { if (!off) setXlm(b >= 0 ? b : null); }).catch(() => { if (!off) setXlm(null); });
    else S.horizon.loadAccount(signer.address).then((acc) => { if (!off) setXlm(Number((acc.balances.find((x: any) => x.asset_type === "native") as any)?.balance ?? 0)); }).catch(() => { if (!off) setXlm(null); });
    return () => { off = true; };
  }, [signer?.address, tick, localTick]);
  const mineKey = (mine as string[]).join();
  useEffect(() => {
    if (!logged) { setRows(null); return; }
    let off = false;
    (async () => {
      const ids = await escrow.recentIds(200);
      const res = (await Promise.all(ids.map((i) => escrow.get(i).catch(() => null)))).filter(Boolean) as S.Commission[];
      const list = mine as string[];
      const own = res.filter((c) => list.includes(c.collector) || list.includes(c.artist));
      const addrs = [...new Set(own.flatMap((c) => [c.artist, c.collector]))];
      const names: Record<string, { name?: string; slug?: string } | null> = {};
      await Promise.all(addrs.map(async (a) => { names[a] = await API.byAddress(a).catch(() => null); }));
      const full = own.map((c) => ({
        ...c,
        slug: names[c.artist]?.slug || (c.artist === KATHO.address ? KATHO_SLUG : undefined),
        artistName: names[c.artist]?.name || (c.artist === KATHO.address ? "Katho" : ""),
        collectorName: names[c.collector]?.name || "",
      }));
      if (!off) setRows(fundRows(full, list));
    })().catch(() => { if (!off) setRows([]); });
    return () => { off = true; };
  }, [tick, localTick, mineKey, logged]);

  if (!logged && !me?.session) {
    return (
      <section className="sheet settings funds">
        <h2 className="h">{t.fundsTitle}</h2>
        <div className="enter"><p>{meLoaded === false ? t.loading : t.fundsLogin}</p>{meLoaded !== false && <button className="btn ink" onClick={() => setEnterOpen(true)}>{t.login}</button>}</div>
      </section>
    );
  }

  const sum = rows ? summarize(rows) : null;
  const shown = rows ? filterRows(rows, filter) : [];
  const avail = bal === undefined ? "…" : bal === null || bal < 0 ? t.noUsdc : money(bal);
  const loadTest = async () => {
    if (!signer) return;
    setFaucet({ busy: true });
    try {
      await S.fundWithFriendbot(signer.address).catch(() => {});
      await S.ensureTrustline(signer);
      await S.requestUsdc(signer.address);
      setFaucet({ text: t.sentUsdc });
      setLocalTick((x) => x + 1);
    } catch (e: any) {
      setFaucet({ text: e?.message || t.errors.faucet, err: true });
    }
  };
  const copy = async () => { try { await navigator.clipboard.writeText(signer.address); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {} };
  const who = (r: FundRow) => r.counterparty || (r.role === "purchase" && r.counterpartySlug ? `@${r.counterpartySlug}` : r.role === "sale" ? t.aCollector : t.artist);

  return (
    <>
      <section className="funds-head">
        <h1 className="funds-h1">{t.fundsTitle}</h1>
        <p className="label">{t.fundsAvailable}</p>
        <p className="funds-bal" data-testid="funds-available">{signer ? avail : "…"}</p>
        <div className="funds-actions">
          {signer && NETWORK === "testnet" && <button type="button" className="btn ink" disabled={!!faucet?.busy || !!busy} onClick={loadTest}>{faucet?.busy ? t.preparing : t.fundsLoadTest}</button>}
          <a className="btn" href="/configuracion#cobrar">{t.fundsWithdraw}</a>
        </div>
        {faucet?.text && <p className={`funds-msg${faucet.err ? " err" : ""}`} role={faucet.err ? "alert" : "status"}>{faucet.text}</p>}
        {signer && (
          <details className="tech-details">
            <summary>{t.techDetails}</summary>
            <dl className="kv tech-kv">
              <div><dt>{t.setWallet}</dt><dd className="mono wrap">{signer.address} <button type="button" className="linklike" onClick={copy}>{copied ? t.fundsCopied : t.fundsCopy}</button> <a href={accLink(signer.address)} target="_blank" rel="noreferrer">{t.setExplorer}</a></dd></div>
              <div><dt>XLM</dt><dd>{xlm === null ? "…" : fmt(xlm)} XLM</dd></div>
              <div><dt>{t.balanceLabel}</dt><dd>{bal === undefined ? "…" : bal === null || bal === -1 ? t.noUsdc : `${fmt(bal)} USDC`}</dd></div>
            </dl>
          </details>
        )}
      </section>
      <section className="funds-sum" aria-label={t.fundsTitle}>
        <div><span className="label">{t.fundsAvailable}</span><b>{signer ? avail : "…"}</b></div>
        <div><span className="label">{t.fundsInProgress}</span><b>{sum ? usd(sum.inProgress) : "…"}</b></div>
        <div><span className="label">{t.fundsCollected}</span><b>{sum ? usd(sum.collected) : "…"}</b></div>
        <div><span className="label">{t.fundsBought}</span><b>{sum ? usd(sum.bought) : "…"}</b></div>
      </section>
      <section className="funds-hist">
        <h2 className="h">{t.fundsHistory}</h2>
        <div className="switch mine-tabs" role="tablist" aria-label={t.fundsHistory}>
          {([["all", t.fundsAll, rows?.length], ["sale", t.fundsSales, sum?.sales], ["purchase", t.fundsPurchases, sum?.purchases]] as const).map(([k, label, n]) => (
            <button key={k} type="button" role="tab" aria-selected={filter === k} className={filter === k ? "on" : ""} onClick={() => setFilter(k)}>{label}{n !== undefined ? ` · ${n}` : ""}</button>
          ))}
        </div>
        {!signer ? <p className="mono">{t.loading}</p>
          : rows === null ? <p className="mono">{t.loading}</p>
          : shown.length === 0 ? (
            <div className="funds-empty">
              <p>{filter === "sale" ? t.fundsEmptySales : t.fundsEmpty}</p>
              <p className="funds-empty-links">
                {filter === "sale" && me?.profile ? <a className="chip" href={`/@${me.profile.slug}`}>{t.fundsShareProfile}</a> : <a className="chip" href="/artistas">{t.fundsExplore}</a>}
              </p>
            </div>
          ) : (
            <ul className="funds-list">
              {shown.map((r) => (
                <li key={r.key} className="funds-row">
                  <div className="funds-row-main">
                    <span className={`funds-kind ${r.role}`}>{r.role === "sale" ? t.fundsSale : t.fundsPurchase}</span>
                    <a className="funds-title" href={r.href}>{r.title}</a>
                    <span className="small">{r.role === "sale" ? t.from : t.to} {who(r)} · {fecha(r.createdAt)}</span>
                    <span className="small funds-state">{stateText(r, t)}</span>
                  </div>
                  <div className="funds-row-side">
                    <b>{usd(r.role === "sale" ? (r.state === "done" || r.state === "refunded" ? r.released : r.total) : r.total - r.refunded)}</b>
                    {r.role === "sale" && r.state !== "done" && r.state !== "refunded" && r.released > 0n && <span className="small">{t.fundsCollectedSoFar(usd(r.released))}</span>}
                    <span className="funds-links"><a className="small" href={r.href}>{t.fundsSeeCommission}</a>{r.certHref && <a className="small" href={r.certHref}>{t.fundsSeeCert}</a>}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
      </section>
    </>
  );
}
