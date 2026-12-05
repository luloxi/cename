import { useRef, useState, type FormEvent } from "react";
import { emailLooksValid, markNewsletterDone, messageFor, NEWSLETTER_URL } from "./newsletter";
import type { Lang, T } from "./i18n";

type State = { kind: "idle" } | { kind: "sending" } | { kind: "ok" | "error"; text: string };

/** One field and one button in the footer. The result stays in view above the mobile keyboard. */
export function NewsletterForm({ t, lang, compact, onSubscribed }: { t: T; lang: Lang; compact?: boolean; onSubscribed?: () => void }) {
  const [state, setState] = useState<State>({ kind: "idle" });
  const status = useRef<HTMLParagraphElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const honey = useRef<HTMLInputElement>(null);
  const copy = { ok: t.nlOk, invalid: t.nlInvalid, limit: t.nlLimit, error: t.nlError };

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
      {compact ? null : <p className="nl-title">{t.nlTitle}</p>}
      <div className="nl-row">
        <input
          ref={input}
          type="email"
          name="email"
          inputMode="email"
          autoComplete="email"
          maxLength={254}
          placeholder={t.nlPlaceholder}
          aria-label={t.nlPlaceholder}
          className="nl-input"
          onFocus={() => setTimeout(() => input.current?.scrollIntoView({ block: "center", behavior: "smooth" }), 300)}
        />
        <button type="submit" className="nl-btn" disabled={state.kind === "sending"}>
          {state.kind === "sending" ? t.nlSending : t.nlButton}
        </button>
      </div>
      <div className="nl-hp" aria-hidden="true">
        <input ref={honey} type="text" name="website" tabIndex={-1} autoComplete="off" />
      </div>
      <p ref={status} className={`nl-status${state.kind === "error" ? " is-error" : ""}`} role="status" aria-live="polite">
        {state.kind === "ok" || state.kind === "error" ? state.text : ""}
      </p>
    </form>
  );
}
