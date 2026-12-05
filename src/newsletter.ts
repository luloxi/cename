/** Public Malito list for this site. CORS is only allowed for cename.lulox.com.ar. */
export const NEWSLETTER_URL = "https://malito.lulox.com.ar/b/s/cename";

export function emailLooksValid(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export type NewsletterCopy = { ok: string; invalid: string; limit: string; error: string };

/** Maps the JSON from Malito (or a failed parse) to the message shown under the form. */
export function messageFor(result: { ok?: boolean; error?: string } | null, copy: NewsletterCopy): { ok: boolean; text: string } {
  if (result?.ok) return { ok: true, text: copy.ok };
  if (result?.error === "invalid") return { ok: false, text: copy.invalid };
  if (result?.error === "rate_limited") return { ok: false, text: copy.limit };
  return { ok: false, text: copy.error };
}
