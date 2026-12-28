import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { emailLooksValid, markNewsletterDone, messageFor, NEWSLETTER_URL } from "./newsletter";
import type { Lang, T } from "./i18n";

type State = { kind: "idle" } | { kind: "sending" } | { kind: "ok" | "error"; text: string };

export function NewsletterForm({ t, lang, compact, onSubscribed, onDismiss, titleId }: { t: T; lang: Lang; compact?: boolean; onSubscribed?: () => void; onDismiss?: () => void; titleId?: string }) {
  const [state, setState] = useState<State>({ kind: "idle" });
  const inputId = useId();
  const status = useRef<HTMLParagraphElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const honey = useRef<HTMLInputElement>(null);
  const copy = { ok: t.nlOk, invalid: t.nlInvalid, limit: t.nlLimit, error: t.nlError };

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const keepVisible = () => {
      if (input.current && document.activeElement === input.current) input.current.scrollIntoView({ block: "center" });
    };
    viewport.addEventListener("resize", keepVisible);
    return () => viewport.removeEventListener("resize", keepVisible);
  }, []);

  const reveal = () => requestAnimationFrame(() => status.current?.scrollIntoView({ block: "center", behavior: "smooth" }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (state.kind === "sending") return;
    const email = input.current?.value.trim() ?? "";
    if (!emailLooksValid(email)) {
      setState({ kind: "error", text: t.nlInvalid });
      reveal();
      return;
    }
    setState({ kind: "sending" });
    try {
      const res = await fetch(NEWSLETTER_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, lang, website: honey.current?.value ?? "" }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      const msg = messageFor(data, copy);
      setState({ kind: msg.ok ? "ok" : "error", text: msg.text });
      if (msg.ok) {
        markNewsletterDone();
        if (input.current) input.current.value = "";
        input.current?.blur();
        onSubscribed?.();
      }
    } catch {
      setState({ kind: "error", text: t.nlError });
    }
    reveal();
  }

  return (
    <form className={`nl-form${compact ? " is-compact" : ""}`} onSubmit={submit} noValidate data-testid="newsletter-form">
      <p id={titleId} className="nl-title">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="m3.5 7 8.5 6 8.5-6" />
        </svg>
        <span>{t.nlTitle}</span>
      </p>
      <p className="nl-description">{t.nlDescription}</p>
      <div className="nl-row">
        <label className="nl-label" htmlFor={inputId}>{t.nlEmail}</label>
        <input
          id={inputId}
          ref={input}
          type="email"
          name="email"
          inputMode="email"
          autoComplete="email"
          maxLength={254}
          placeholder={t.nlPlaceholder}
          className="nl-input"
          onFocus={() => setTimeout(() => input.current?.scrollIntoView({ block: "center", behavior: "smooth" }), 300)}
        />
      </div>
      <div className="nl-actions">
        {onDismiss ? <button type="button" className="nl-dismiss" onClick={onDismiss} data-testid="newsletter-modal-close">{t.nlNoThanks}</button> : null}
        <button type="submit" className="nl-btn" disabled={state.kind === "sending"}>
          {state.kind === "sending" ? t.nlSending : t.nlButton}
        </button>
      </div>
      <div className="nl-hp" aria-hidden="true">
        <input ref={honey} type="text" name="website" tabIndex={-1} autoComplete="off" />
      </div>
      <p ref={status} className={`nl-status${state.kind === "error" ? " is-error" : ""}`} role={state.kind === "error" ? "alert" : "status"} aria-live={state.kind === "error" ? "assertive" : "polite"}>
        {state.kind === "ok" || state.kind === "error" ? state.text : ""}
      </p>
    </form>
  );
}
