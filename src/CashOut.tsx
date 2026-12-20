import { useEffect, useRef, useState } from "react";
import * as S from "./stellar";
import { txLink, NETWORK_PASSPHRASE, NETWORK } from "./config";
import { TransactionBuilder } from "@stellar/stellar-sdk";

type Quote = { quoteId: string; fiatAmount: number | null; fiatCurrency: string; settlementAmount: string; exchangeRate: string; protocolFeeUsd: string | null; expiresAt: string | null; qrInfo: { beneficiaryName: string | null; bankName: string | null } | null };
type Phase = "form" | "quoted" | "paying" | "done" | "failed";

async function api<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetch(path, body === undefined ? { credentials: "same-origin" } : { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(String(j.error || "gaian_error")), { code: String(j.error || "gaian_error") });
  return j as T;
}

/** Argentine interoperable QR (Bind PSP staging sample, open amount). Gaian sandbox accepts it for AR. */
export const SANDBOX_AR_QR = "00020101021102080000000041370012com.TESTbind98113069226478599020143220018B00000495128ET000Z5015001130707101020512600220000531909000067076630520454115802AR5918GRANJAS CARNAVE SA6012BUENOS AIRES61041000530303262100706S1691281050001Z63043626";
const TERMINAL: Record<string, "done" | "failed"> = { completed: "done", failed: "failed", cancelled: "failed", expired: "failed" };

/** Cash out testnet USDC to ARS through Gaian, shown in Settings under the USDC balance. */
export function CashOut({ t, lang, signer, me, setEnterOpen }: any) {
  const [rate, setRate] = useState<{ available: boolean; configured?: boolean; exchangeRate?: string } | null>(null);
  const [bal, setBal] = useState<number | null>(null);
  const [qr, setQr] = useState("");
  const [amount, setAmount] = useState("");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [phase, setPhase] = useState<Phase>("form");
  const [left, setLeft] = useState(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; err?: boolean } | null>(null);
  const [hash, setHash] = useState<string | null>(null);
  const [statusLabel, setStatusLabel] = useState<string>("");
  const box = useRef<HTMLDivElement>(null);
  const result = useRef<HTMLParagraphElement>(null);
  const logged = !!me?.session?.address;

  useEffect(() => {
    if (!logged) return;
    api<any>("/api/gaian/rate?country=AR").then(setRate).catch(() => setRate({ available: false }));
  }, [logged]);
  useEffect(() => { if (signer) S.usdcBalance(signer.address).then((b) => setBal(b !== null && b >= 0 ? b : null)).catch(() => setBal(null)); else setBal(null); }, [signer?.address, phase]);

  useEffect(() => {
    if (phase !== "quoted" || !quote) return;
    const parsed = quote.expiresAt ? Date.parse(quote.expiresAt) : NaN;
    const end = Number.isFinite(parsed) ? parsed : Date.now() + 120_000;
    const f = () => setLeft(Math.max(0, Math.round((end - Date.now()) / 1000)));
    f();
    const id = setInterval(f, 1000);
    return () => clearInterval(id);
  }, [phase, quote]);

  useEffect(() => { if (msg || phase === "quoted" || phase === "done" || phase === "failed") requestAnimationFrame(() => result.current?.scrollIntoView({ block: "center", behavior: "smooth" })); }, [msg, phase]);

  const keepVisible = (e: React.FocusEvent<HTMLElement>) => { const el = e.currentTarget; setTimeout(() => el.scrollIntoView({ block: "center", behavior: "smooth" }), 300); };
  const errText = (code: string) => t.gaianErr[code] || t.gaianErr.gaian_error;

  const getQuote = async () => {
    setMsg(null);
    const amt = Number(amount.replace(",", "."));
    if (!qr.trim()) return setMsg({ text: t.gaianErr.bad_qr, err: true });
    if (!Number.isFinite(amt) || amt <= 0) return setMsg({ text: t.gaianErr.bad_amount, err: true });
    setBusy(true);
    try {
      const q = await api<Quote>("/api/gaian/prepare", { qrString: qr.trim(), amountArs: amt, fromAddress: signer.address });
      setQuote(q); setPhase("quoted");
    } catch (e: any) { setMsg({ text: errText(e.code), err: true }); }
    finally { setBusy(false); }
  };

  const pay = async () => {
    if (!quote || !signer) return;
    setMsg(null); setBusy(true); setPhase("paying");
    try {
      const o = await api<{ orderId: string; encodedTransaction: string }>("/api/gaian/order", { quoteId: quote.quoteId });
      const signed = parseTx(await signer.sign(o.encodedTransaction));
      let h: string;
      try {
        const sp = await S.submitSponsored((signed as any).toXDR());
        // Gaian verifies the payment by its own hash, which is the inner hash when CENAME paid the fee.
        h = sp ? sp.innerHash : (await S.horizon.submitTransaction(signed as any)).hash;
      }
      catch (e: any) {
        const codes = JSON.stringify(e?.response?.data?.extras?.result_codes || e?.message || "");
        throw Object.assign(new Error("submit"), { code: /underfunded|balance/.test(codes) ? "balance" : /too_late/.test(codes) ? "quote_expired" : "submit_failed" });
      }
      setHash(h);
      let v = await api<{ status: number; statusLabel: string }>("/api/gaian/verify", { orderId: o.orderId, transactionHash: h });
      for (let i = 0; v.status === 0 && i < 5; i++) { await new Promise((r) => setTimeout(r, 2500)); v = await api("/api/gaian/verify", { orderId: o.orderId, transactionHash: h }); }
      if (v.status === 2) { setPhase("failed"); setMsg({ text: t.gaianVerifyFailed, err: true }); return; }
      for (let i = 0; i < 40; i++) {
        let s: { statusLabel: string | null };
        try { s = await api<{ statusLabel: string | null }>("/api/gaian/status/" + encodeURIComponent(o.orderId)); }
        catch (e: any) { if (e?.code === "too_many" || e?.code === "network") { await new Promise((r) => setTimeout(r, 5000)); continue; } throw e; }
        const label = s.statusLabel || "";
        setStatusLabel(label);
        const end = TERMINAL[label];
        if (end) { setPhase(end); setMsg(end === "done" ? { text: t.gaianDone } : { text: t.gaianFailed, err: true }); return; }
        await new Promise((r) => setTimeout(r, 3000));
      }
      setPhase("paying"); setMsg({ text: t.gaianStillProcessing });
    } catch (e: any) {
      setPhase("quoted"); setMsg({ text: e?.code ? errText(e.code) : String(e?.message || t.gaianErr.gaian_error), err: true });
    } finally { setBusy(false); }
  };

  const reset = () => { setPhase("form"); setQuote(null); setMsg(null); setHash(null); setStatusLabel(""); };

  return (
    <div className="cashout" ref={box} id="cobrar">
      <h3>{t.gaianH}</h3>
      {!logged || !signer ? (
        <p><button type="button" className="btn" onClick={() => setEnterOpen(true)}>{t.login}</button></p>
      ) : rate && rate.configured === false ? (
        <p className="small">{t.gaianOff}</p>
      ) : (
        <>
          <dl className="kv">
            {rate?.available && <div><dt>{t.gaianRate}</dt><dd>1 USDC ≈ {Number(rate.exchangeRate).toLocaleString(lang === "en" ? "en-US" : "es-AR", { maximumFractionDigits: 2 })} ARS</dd></div>}
            <div><dt>{t.balanceLabel}</dt><dd>{bal === null ? "…" : bal.toFixed(2) + " USDC"}</dd></div>
          </dl>
          {(phase === "form" || phase === "quoted") && (
            <div className="cashout-form">
              <label htmlFor="gaian-qr">{t.gaianQr}</label>
              <textarea id="gaian-qr" rows={2} value={qr} placeholder={t.gaianQrPh} disabled={busy || phase === "quoted"} onFocus={keepVisible} onChange={(e) => setQr(e.target.value)} />
              <label htmlFor="gaian-amt">{t.gaianAmount}</label>
              <input id="gaian-amt" inputMode="decimal" value={amount} placeholder="1000" disabled={busy || phase === "quoted"} onFocus={keepVisible} onChange={(e) => setAmount(e.target.value)} />
              {phase === "form" && (
                <div className="cashout-actions">
                  <button type="button" className="btn ink" disabled={busy} onClick={getQuote}>{busy ? t.gaianQuoting : t.gaianQuote}</button>
                  {NETWORK === "testnet" && <button type="button" className="btn cashout-test" disabled={busy} onClick={() => { setQr(SANDBOX_AR_QR); if (!amount) setAmount("2000"); setMsg(null); }}>{t.gaianTestQr}</button>}
                </div>
              )}
            </div>
          )}
          {quote && (phase === "quoted" || phase === "paying") && (
            <div className="cashout-quote">
              <dl className="kv">
                <div><dt>{t.gaianYouPay}</dt><dd>{Number(quote.settlementAmount).toFixed(2)} USDC</dd></div>
                <div><dt>{t.gaianYouGet}</dt><dd>{quote.fiatAmount ?? amount} {quote.fiatCurrency}</dd></div>
                <div><dt>{t.gaianRate}</dt><dd>{quote.exchangeRate}</dd></div>
                {quote.protocolFeeUsd && <div><dt>{t.gaianFee}</dt><dd>{quote.protocolFeeUsd} USD</dd></div>}
                {quote.qrInfo?.beneficiaryName && <div><dt>{t.gaianTo}</dt><dd>{quote.qrInfo.beneficiaryName}</dd></div>}
              </dl>
              {phase === "quoted" && <p className="small">{left > 0 ? t.gaianExpires(left) : t.gaianExpired}</p>}
              <div className="cashout-actions">
                {phase === "quoted" && left > 0 && <button type="button" className="btn ink" disabled={busy} onClick={pay}>{t.gaianPay}</button>}
                {phase === "paying" && <button type="button" className="btn ink" disabled>{t.gaianPaying}</button>}
                {phase === "quoted" && <button type="button" className="btn" disabled={busy} onClick={reset}>{left > 0 ? t.gaianChange : t.gaianQuoteAgain}</button>}
              </div>
            </div>
          )}
          {(msg || hash) && (
            <p ref={result} className={"small cashout-msg" + (msg?.err ? " err" : "")} role="status">
              {msg?.text}{statusLabel && phase === "paying" ? " (" + (t.gaianStatus[statusLabel] || statusLabel) + ")" : ""}
              {hash && <> · <a href={txLink(hash)} target="_blank" rel="noreferrer">{t.gaianViewTx}</a></>}
            </p>
          )}
          {(phase === "done" || phase === "failed") && <button type="button" className="btn" onClick={reset}>{t.gaianAgain}</button>}
        </>
      )}
      <p className="small cashout-badge">{t.gaianBadge}</p>
    </div>
  );
}

const parseTx = (xdr: string) => TransactionBuilder.fromXDR(xdr, NETWORK_PASSPHRASE);
