import { useEffect, useState } from "react";
import * as S from "./stellar";
import * as API from "./api";
import { averageStars } from "./reviews";
import type { T } from "./i18n";

function Stars({ n }: { n: number }) {
  const v = Math.round(n * 10) / 10;
  return (
    <span className="stars" aria-label={`${v}`}>
      {[1, 2, 3, 4, 5].map((i) => <span key={i} className={i <= Math.round(n) ? "on" : ""} aria-hidden>★</span>)}
    </span>
  );
}

function StarPick({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  return (
    <div className="star-pick" role="radiogroup" aria-label={label}>
      {[1, 2, 3, 4, 5].map((i) => (
        <button key={i} type="button" role="radio" aria-checked={value === i} className={i <= value ? "on" : ""} onClick={() => onChange(i)}>★</button>
      ))}
    </div>
  );
}

function fmtDate(iso: string, lang: string) {
  const d = new Date(iso + (iso.length <= 10 ? "T12:00:00" : ""));
  if (Number.isNaN(+d)) return iso;
  return d.toLocaleDateString(lang === "en" ? "en-US" : "es-AR", { day: "numeric", month: "short", year: "numeric" });
}

export type Eligible = { commissionId: number; type: string; date: string; mine?: { stars: number; text: string } };

export function PastCommissions({ t, lang, slug, artistAddress, signer, tick }: { t: T; lang: "es" | "en"; slug: string; artistAddress: string; signer: S.Signer | null; tick: number }) {
  const [items, setItems] = useState<API.ReviewItem[] | null>(null);
  const [eligible, setEligible] = useState<Eligible[]>([]);
  const [edit, setEdit] = useState<number | null>(null);
  const [stars, setStars] = useState(5);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const load = () => API.getReviews(slug).then((r) => setItems(r.items)).catch(() => setItems([]));
  useEffect(() => { load(); }, [slug, tick]);

  useEffect(() => {
    if (!signer) { setEligible([]); return; }
    let gone = false;
    (async () => {
      try {
        const n = await S.getCount();
        const from = Math.max(1, n - 29);
        const found: Eligible[] = [];
        const reviews = await API.getReviews(slug).catch(() => ({ items: [] as API.ReviewItem[] }));
        for (let i = n; i >= from; i--) {
          let c: S.Commission;
          try { c = await S.getCommission(i); } catch { continue; }
          if (c.collector !== signer.address || c.status !== 6) continue;
          let belongs = c.artist === artistAddress;
          if (!belongs) {
            const meta = await API.getCommissionTerms(i).catch(() => null);
            belongs = !!(meta && meta.slug === slug);
          }
          if (!belongs) continue;
          const mine = reviews.items.find((r) => r.commissionId === i && !r.example);
          const date = c.created_at ? new Date(Number(c.created_at) * 1000).toISOString().slice(0, 10) : "";
          found.push({ commissionId: i, type: String(c.title || "").split(" · ")[0] || String(c.title || ""), date, mine: mine ? { stars: mine.stars, text: mine.text } : undefined });
        }
        if (gone) return;
        setEligible(found);
        const first = found[0];
        if (first) { setEdit(first.commissionId); setStars(first.mine?.stars || 5); setText(first.mine?.text || ""); }
      } catch { if (!gone) setEligible([]); }
    })();
    return () => { gone = true; };
  }, [slug, artistAddress, signer?.address, tick]);

  useEffect(() => {
    if (location.hash !== "#resenas" && location.hash !== "#reseñas" && location.hash !== "#reviews") return;
    const go = () => document.getElementById("resenas")?.scrollIntoView({ behavior: "smooth", block: "start" });
    go(); const x = setTimeout(go, 80); return () => clearTimeout(x);
  }, [items, slug]);

  const save = async () => {
    if (!edit || !signer || !text.trim() || stars < 1) return;
    setBusy(true); setErr("");
    try {
      await API.putReview(slug, { commissionId: edit, stars, text: text.trim() }, signer);
      await load();
      setEligible((list) => list.map((e) => e.commissionId === edit ? { ...e, mine: { stars, text: text.trim() } } : e));
    } catch (e: any) { setErr(e?.message || String(e)); }
    finally { setBusy(false); }
  };

  const list = items || [];
  const avg = averageStars(list);
  if (!list.length && !eligible.length) return null;
  const formOf = eligible.find((e) => e.commissionId === (edit ?? eligible[0]?.commissionId)) || eligible[0];

  return (
    <section className="block past" id="resenas">
      <h2 className="h">{t.pastTitle}</h2>
      {avg != null && (
        <p className="past-avg">
          <Stars n={avg} /> <b>{avg.toLocaleString(lang === "en" ? "en-US" : "es-AR", { minimumFractionDigits: avg % 1 ? 1 : 0, maximumFractionDigits: 1 })}</b>
          <span className="small"> · {t.pastCount(list.length)}</span>
        </p>
      )}

      {formOf && (
        <form className="review-form" onSubmit={(e) => { e.preventDefault(); save(); }}>
          <p className="label">{formOf.mine ? t.editReview : t.leaveReview}</p>
          <p className="small">{formOf.type}{formOf.date ? ` · ${fmtDate(formOf.date, lang)}` : ""}</p>
          {eligible.length > 1 && (
            <select value={formOf.commissionId} onChange={(e) => {
              const id = Number(e.target.value);
              const x = eligible.find((i) => i.commissionId === id);
              setEdit(id); setStars(x?.mine?.stars || 5); setText(x?.mine?.text || "");
            }}>
              {eligible.map((e) => <option key={e.commissionId} value={e.commissionId}>{e.type}{e.date ? ` · ${fmtDate(e.date, lang)}` : ""}</option>)}
            </select>
          )}
          <StarPick value={stars} onChange={setStars} label={t.starsLabel} />
          <textarea rows={3} maxLength={280} value={text} onChange={(e) => setText(e.target.value)} placeholder={t.reviewPh} />
          <button type="submit" className="btn ink" disabled={busy || text.trim().length < 4}>{busy ? t.savingReview : t.saveReview}</button>
          {err && <p className="small bad">{err}</p>}
        </form>
      )}

      {list.length > 0 && (
        <ul className="past-list">
          {list.map((r) => (
            <li key={r.id} className="past-item">
              {r.img && <img src={r.img} alt="" width={72} height={72} />}
              <div>
                <p className="past-meta">
                  <b>{lang === "en" ? r.typeEn || r.type : r.type}</b>
                  <span> · {r.name}</span>
                  <span> · {fmtDate(r.date, lang)}</span>
                  {r.example && <>{" "}<span className="ex">{t.exampleTag}</span></>}
                </p>
                <Stars n={r.stars} />
                <p>{lang === "en" ? r.textEn || r.text : r.text}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
