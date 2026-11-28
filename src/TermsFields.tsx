import { DEFAULT_BUILDER, normalizeBuilder, renderTerms, type ArtistTerms, type TermsBuilder } from "./terms";
import type { T } from "./i18n";
import type { Artist } from "./artist";

const REVS = [0, 1, 2, 3] as const;
const EXTS = [0, 7, 14, 30] as const;

export function TermsFields({ t, lang, d, set }: { t: T; lang: "es" | "en"; d: Artist; set: (p: Partial<Artist>) => void }) {
  const terms: ArtistTerms = d.terms || { mode: "default" };
  const mode = terms.mode || "default";
  const b = normalizeBuilder(terms.builder);
  const up = (patch: Partial<ArtistTerms>) => set({ terms: { ...terms, ...patch } });
  const upB = (patch: Partial<TermsBuilder>) => up({ mode: "builder", builder: { ...b, ...patch } });
  const preview = renderTerms(mode === "default" ? { mode: "default" } : mode === "custom" ? { mode: "custom", custom: terms.custom } : { mode: "builder", builder: b }, lang);

  return (
    <fieldset className="plain terms-fields">
      <legend className="label">{t.myTerms}</legend>
      <p className="small hint">{t.myTermsHint}</p>
      <div className="term-modes" role="radiogroup" aria-label={t.myTerms}>
        {(["default", "custom", "builder"] as const).map((m) => (
          <label key={m} className={mode === m ? "on" : ""}>
            <input type="radio" name="terms-mode" checked={mode === m} onChange={() => up({ mode: m, ...(m === "builder" && !terms.builder ? { builder: DEFAULT_BUILDER } : {}) })} />
            {m === "default" ? t.termsDefault : m === "custom" ? t.termsCustom : t.termsBuilder}
          </label>
        ))}
      </div>

      {mode === "custom" && (
        <label className="terms-custom">{t.termsCustomLabel}
          <textarea rows={8} maxLength={4000} value={terms.custom || ""} onChange={(e) => up({ mode: "custom", custom: e.target.value })} placeholder={t.termsCustomPh} />
        </label>
      )}

      {mode === "builder" && (
        <div className="term-builder">
          <label>{t.tbRevisions}
            <select value={b.revisions} onChange={(e) => upB({ revisions: Number(e.target.value) as TermsBuilder["revisions"] })}>
              {REVS.map((n) => <option key={n} value={n}>{t.tbRevN(n)}</option>)}
            </select>
          </label>
          <label>{t.tbCommercial}
            <select value={b.commercial ? "yes" : "no"} onChange={(e) => upB({ commercial: e.target.value === "yes" })}>
              <option value="no">{t.tbNo}</option>
              <option value="yes">{t.tbYes}</option>
            </select>
          </label>
          <label>{t.tbCredit}
            <select value={b.credit ? "yes" : "no"} onChange={(e) => upB({ credit: e.target.value === "yes" })}>
              <option value="yes">{t.tbYes}</option>
              <option value="no">{t.tbNo}</option>
            </select>
          </label>
          <label>{t.tbReproduction}
            <select value={b.reproduction} onChange={(e) => upB({ reproduction: e.target.value as TermsBuilder["reproduction"] })}>
              <option value="personal">{t.tbRepPersonal}</option>
              <option value="shared">{t.tbRepShared}</option>
              <option value="artist">{t.tbRepArtist}</option>
            </select>
          </label>
          <label>{t.tbExtension}
            <select value={b.extensionDays} onChange={(e) => upB({ extensionDays: Number(e.target.value) as TermsBuilder["extensionDays"] })}>
              {EXTS.map((n) => <option key={n} value={n}>{t.tbExtN(n)}</option>)}
            </select>
          </label>
          <label>{t.tbCancel}
            <select value={b.cancellation} onChange={(e) => upB({ cancellation: e.target.value as TermsBuilder["cancellation"] })}>
              <option value="before_accept">{t.tbCanBeforeAccept}</option>
              <option value="before_sketches">{t.tbCanBeforeSketches}</option>
              <option value="never_after_accept">{t.tbCanNeverAfter}</option>
            </select>
          </label>
          <label>{t.tbShipping}
            <select value={b.shipping} onChange={(e) => upB({ shipping: e.target.value as TermsBuilder["shipping"] })}>
              <option value="collector">{t.tbShipCollector}</option>
              <option value="artist">{t.tbShipArtist}</option>
              <option value="split">{t.tbShipSplit}</option>
            </select>
          </label>
          <label>{t.tbRoyalty}
            <select value={b.royalty ? "yes" : "no"} onChange={(e) => upB({ royalty: e.target.value === "yes" })}>
              <option value="yes">{t.tbYes}</option>
              <option value="no">{t.tbNo}</option>
            </select>
          </label>
        </div>
      )}

      <details className="terms-preview" open={mode === "builder" || mode === "default"}>
        <summary>{t.termsPreview}</summary>
        <div className="terms-preview-body">{preview.split(/\n\n+/).map((p, i) => <p key={i}>{p}</p>)}</div>
      </details>
    </fieldset>
  );
}

export function ArtistTermsBox({ t, name, text }: { t: T; name: string; text: string }) {
  return (
    <details className="artist-terms">
      <summary>{t.termsOf(name)}</summary>
      <div className="terms-preview-body">{text.split(/\n\n+/).map((p, i) => <p key={i}>{p}</p>)}</div>
    </details>
  );
}
