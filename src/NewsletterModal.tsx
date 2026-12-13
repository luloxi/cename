import { useEffect, useId, useRef, useState, type MouseEvent } from "react";
import { NewsletterForm } from "./NewsletterForm";
import { CAL_URL } from "./config";
import type { Lang, T } from "./i18n";
import {
  NEWSLETTER_DELAY_MS,
  fieldInProgress,
  loadMemory,
  pathBlocksPrompt,
  saveMemory,
  shouldOffer,
} from "./newsletter";

function focusables(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(
    'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
  )].filter((el) => el.getAttribute("aria-hidden") !== "true" && el.tabIndex !== -1);
}

function Envelope() {
  return (
    <svg className="nlm-icon" viewBox="0 0 48 36" width="48" height="36" aria-hidden="true">
      <rect x="1.5" y="1.5" width="45" height="33" rx="4" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M3 4.5 24 20 45 4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}

/** After a short delay, a small mail suggestion. At most once every 24 hours, unless the visitor already said no or is on the list. */
export function NewsletterPrompt({ t, lang, signedIn, loginOpen }: { t: T; lang: Lang; signedIn: boolean; loginOpen: boolean }) {
  const [open, setOpen] = useState(false);
  const [dismiss, setDismiss] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const path = typeof location !== "undefined" ? location.pathname : "/";
  const hash = typeof location !== "undefined" ? location.hash : "";

  useEffect(() => {
    let cancelled = false;
    let timer = 0;
    const blocked = () =>
      loginOpen ||
      pathBlocksPrompt(location.pathname, location.hash) ||
      Boolean(document.querySelector(".modal, .modal.after-login")) ||
      fieldInProgress(document.activeElement);
    const run = async () => {
      if (cancelled) return;
      const memory = loadMemory();
      if (!shouldOffer({ now: Date.now(), ...memory, blocked: blocked() })) {
        if (memory.hide) return;
        if (blocked()) timer = window.setTimeout(run, 3000);
        return;
      }
      if (signedIn) {
        try {
          const res = await fetch("/api/newsletter/status", { credentials: "same-origin" });
          const data = (await res.json().catch(() => null)) as { listed?: boolean } | null;
          if (cancelled) return;
          if (data?.listed) {
            saveMemory({ hide: true });
            return;
          }
        } catch {
          /* if the check fails we may still offer */
        }
      }
      if (cancelled || !shouldOffer({ now: Date.now(), ...loadMemory(), blocked: blocked() })) {
        if (!cancelled && blocked()) timer = window.setTimeout(run, 3000);
        return;
      }
      saveMemory({ seen: Date.now() });
      setOpen(true);
    };
    timer = window.setTimeout(run, NEWSLETTER_DELAY_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [signedIn, loginOpen, path, hash]);

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const root = dialogRef.current;
    root?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (dismiss) saveMemory({ hide: true });
        setOpen(false);
        return;
      }
      if (e.key !== "Tab" || !root) return;
      const items = focusables(root);
      if (!items.length) return;
      const i = items.indexOf(document.activeElement as HTMLElement);
      if (e.shiftKey && i <= 0) {
        e.preventDefault();
        items[items.length - 1]?.focus();
      } else if (!e.shiftKey && (i === items.length - 1 || i === -1)) {
        e.preventDefault();
        items[0]?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, [open, dismiss]);

  if (!open) return null;

  const close = () => {
    if (dismiss) saveMemory({ hide: true });
    setOpen(false);
  };

  const onBackdrop = (e: MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) close();
  };

  return (
    <div className="nlm-backdrop" onClick={onBackdrop} data-testid="newsletter-modal-backdrop">
      <div
        ref={dialogRef}
        className="nlm-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        data-testid="newsletter-modal"
      >
        <button type="button" className="nlm-close" onClick={close} aria-label={t.nlClose} data-testid="newsletter-modal-close">
          <span aria-hidden="true">×</span>
        </button>
        <Envelope />
        <p id={titleId} className="nlm-title">{t.nlPrompt}</p>
        <NewsletterForm t={t} lang={lang} compact onSubscribed={() => { saveMemory({ hide: true }); setOpen(false); }} />
        <a className="nl-call" href={CAL_URL} target="_blank" rel="noopener noreferrer" data-testid="newsletter-modal-call">{t.nlCall} ↗</a>
        <label className="nlm-check">
          <input type="checkbox" checked={dismiss} onChange={(e) => setDismiss(e.target.checked)} data-testid="newsletter-modal-dismiss" />
          {t.nlDismiss}
        </label>
      </div>
    </div>
  );
}
