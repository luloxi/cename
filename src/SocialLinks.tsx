import type { T } from "./i18n";

export const CENAME_EMAIL = "mailto:info@cename.com.ar";
export const CENAME_INSTAGRAM = "https://www.instagram.com/cename.com.ar/";
export const CENAME_X = "https://x.com/CENAME_art";

const svg = { viewBox: "0 0 24 24", width: 20, height: 20, "aria-hidden": true, focusable: false } as const;

function MailIcon() {
  return (
    <svg {...svg} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <rect x="2.5" y="5" width="19" height="14" rx="2" />
      <path d="m3.5 6.5 8.5 6.5 8.5-6.5" />
    </svg>
  );
}

function InstagramIcon() {
  return (
    <svg {...svg} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.4" cy="6.6" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

function XIcon() {
  return (
    <svg {...svg} fill="currentColor">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

export function SocialLinks({ t, hideEmail }: { t: T; hideEmail?: boolean }) {
  return (
    <nav className="foot-social" aria-label={t.socialLabel}>
      {!hideEmail && <a href={CENAME_EMAIL} aria-label={t.socialEmail} title={t.socialEmail} data-testid="social-email"><MailIcon /></a>}
      <a href={CENAME_INSTAGRAM} target="_blank" rel="noopener noreferrer" aria-label={t.socialInstagram} title={t.socialInstagram} data-testid="social-instagram"><InstagramIcon /></a>
      <a href={CENAME_X} target="_blank" rel="noopener noreferrer" aria-label={t.socialX} title={t.socialX} data-testid="social-x"><XIcon /></a>
    </nav>
  );
}
