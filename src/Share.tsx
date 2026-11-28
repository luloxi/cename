import { useEffect, useRef, useState } from "react";
import { drawQr, qrPngUrl } from "./qr";
import type { T } from "./i18n";

export function ShareButton({ t, name, url }: { t: T; name: string; url: string }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const canNative = typeof navigator !== "undefined" && typeof navigator.share === "function";

  useEffect(() => {
    if (open && canvas.current) drawQr(canvas.current, url, 180);
  }, [open, url]);
  useEffect(() => {
    if (!open || !box.current) return;
    const el = box.current.querySelector(".share-panel") as HTMLElement | null;
    if (!el) return;
    el.style.transform = "";
    const r = el.getBoundingClientRect();
    const pad = 12;
    let dx = 0;
    if (r.left < pad) dx += pad - r.left;
    if (r.right > innerWidth - pad) dx -= r.right - (innerWidth - pad);
    if (dx) el.style.transform = `translateX(${dx}px)`;
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const d = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", d);
    document.addEventListener("keydown", k);
    return () => { document.removeEventListener("pointerdown", d); document.removeEventListener("keydown", k); };
  }, [open]);

  const text = t.shareText(name, url);
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); } catch {
      const i = document.createElement("input"); i.value = url; document.body.appendChild(i); i.select(); document.execCommand("copy"); i.remove();
    }
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  };
  const native = () => navigator.share({ title: name, text: t.shareNative(name), url }).catch(() => {});
  const download = () => {
    const a = document.createElement("a");
    a.href = qrPngUrl(url, 1024);
    a.download = `cename-${name.replace(/\s+/g, "-").toLowerCase()}.png`;
    a.click();
  };
  const wa = `https://wa.me/?text=${encodeURIComponent(text)}`;
  const x = `https://x.com/intent/tweet?text=${encodeURIComponent(text)}`;
  const tg = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(t.shareNative(name))}`;
  const mail = `mailto:?subject=${encodeURIComponent(t.shareMailSubject(name))}&body=${encodeURIComponent(text)}`;

  return (
    <div className="share" ref={box}>
      <button type="button" className={`chip share-btn${open ? " on" : ""}`} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(!open)}>{t.share}</button>
      {open && (
        <div className="share-panel" role="dialog" aria-label={t.share}>
          <p className="share-kicker">{t.shareKicker(name)}</p>
          {canNative && <button type="button" className="btn small-btn ink" onClick={native}>{t.shareNativeBtn}</button>}
          <button type="button" className="btn small-btn" onClick={copy}>{copied ? t.copied : t.copyLink}</button>
          <canvas ref={canvas} className="share-qr" width={180} height={180} aria-label={t.shareQr} />
          <button type="button" className="link share-dl" onClick={download}>{t.downloadQr}</button>
          <p className="share-apps">
            <a href={wa} target="_blank" rel="noreferrer">WhatsApp</a>
            <a href={x} target="_blank" rel="noreferrer">X</a>
            <a href={tg} target="_blank" rel="noreferrer">Telegram</a>
            <a href={mail}>Mail</a>
          </p>
        </div>
      )}
    </div>
  );
}
