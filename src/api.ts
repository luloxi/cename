import type { Artist } from "./artist";
import type { Signer } from "./stellar";
import { err } from "./i18n";

export type Me = { session: { address?: string; email?: string } | null; profile: { slug: string; name: string; avatar: string } | null };
export type ProfileView = Artist & { canEdit: boolean; hasGoogle: boolean };

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(path, { credentials: "same-origin", ...init });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(err(String(j.error || "generic").replace(/^invalid_.*/, "invalid")));
  return j as T;
}
const put = (body: unknown, method = "PUT"): RequestInit => ({ method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

export const me = () => call<Me>("/api/me");
export const config = () => call<{ google: string | null }>("/api/config");
export const logout = () => call("/api/auth/logout", { method: "POST" });
export async function loginWallet(s: Signer) {
  const c = await call<{ nonce: string; message: string }>(`/api/auth/challenge?address=${s.address}`);
  let signature: string;
  try { signature = await s.signMessage(c.message); } catch { throw new Error(err("login")); }
  return call("/api/auth/wallet", put({ address: s.address, nonce: c.nonce, signature }, "POST"));
}
export const loginGoogle = (credential: string) => call("/api/auth/google", put({ credential }, "POST"));
export const getProfile = (slug: string) => call<ProfileView>(`/api/profiles/${slug}`);
export const checkSlug = (slug: string) => call<{ available: boolean }>(`/api/profiles/check/${slug}`);
export const createProfile = (p: Artist) => call<{ slug: string }>("/api/profiles", put(p, "POST"));
export const saveProfile = (p: Artist) => call(`/api/profiles/${p.slug}`, put(p));
const nameCache = new Map<string, Promise<{ slug: string; name: string } | null>>();
export const byAddress = (a: string) => {
  if (!nameCache.has(a)) nameCache.set(a, call<{ slug: string; name: string } | null>(`/api/profiles/by-address/${a}`).catch(() => null));
  return nameCache.get(a)!;
};

/** Resize in the browser (max 1400px, webp) and upload to R2. */
export async function upload(file: File): Promise<string> {
  const bmp = await createImageBitmap(file).catch(() => null);
  let blob: Blob = file;
  if (bmp) {
    const k = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    blob = await new Promise<Blob>((res) => c.toBlob((b) => res(b || file), "image/webp", 0.85));
  }
  const r = await fetch("/api/upload", { method: "POST", headers: { "content-type": blob.type || "image/webp" }, body: blob, credentials: "same-origin" });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(err("upload"));
  return j.url;
}

export type JournalEntry = { at: number; kind: "note" | "sketch" | "progress" | "registry"; text: string; img?: string; hash?: string };
export const getJournal = (id: number) => call<{ entries: JournalEntry[] }>(`/api/journal/${id}`).then((r) => r.entries);
export const postJournal = (id: number, e: Omit<JournalEntry, "at">) => call<{ entries: JournalEntry[] }>(`/api/journal/${id}`, put(e, "POST")).then((r) => r.entries);

export type Card = { slug: string; name: string; avatar: string; tagline: string; place: string; works: { src: string; title: string }[]; types: { id: string; name: string; priceUsdc: number; color: string }[] };
export type Follows = { slugs: string[]; session: boolean; profiles?: Card[] };
export const getFollows = () => call<Follows>("/api/follows");
export const follow = (slug: string) => call<Follows>(`/api/follows/${slug}`, { method: "POST" });
export const unfollow = (slug: string) => call<Follows>(`/api/follows/${slug}`, { method: "DELETE" });
export const directory = () => call<{ profiles: Card[] }>("/api/profiles").then((r) => r.profiles);
