import { IMAGE_TYPES, LIMITS, type Artist, type Problem } from "./artist";
import type { Signer } from "./stellar";
import { err } from "./i18n";
import type { AdminCard, AdminPost, Post, PostCard, PostFields } from "./blog";

export type Me = { session: { address?: string; email?: string; username?: string; name?: string; kind?: "wallet" | "google" | "password" | "passkey" } | null; profile: { slug: string; name: string; avatar: string } | null; blogAdmin?: boolean };
export type ProfileView = Artist & { canEdit: boolean; hasGoogle: boolean; isDemo?: boolean };

export class ApiError extends Error {
  constructor(message: string, readonly code: string, readonly problem?: Problem) { super(message); }
}
async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let r: Response;
  try { r = await fetch(path, { credentials: "same-origin", ...init }); } catch { throw new ApiError(err("network"), "network"); }
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) {
    const code = String(j.error || "generic");
    throw new ApiError(err(code.replace(/^invalid_.*/, "invalid")), code, j.field ? { path: j.field, rule: j.rule, limit: j.limit } : undefined);
  }
  return j as T;
}
const put = (body: unknown, method = "PUT"): RequestInit => ({ method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

const guestPut = (body: unknown, signer?: Signer | null, method = "PUT"): RequestInit => {
  const init = put(body, method);
  if (signer?.kind === "local") init.headers = { ...init.headers, "x-cename-demo": "1" };
  return init;
};

export const me = () => call<Me>("/api/me");
export const config = () => call<{ google: string | null; embedded: boolean; email: boolean; vapid: string | null }>("/api/config");
export const logout = () => call("/api/auth/logout", { method: "POST" });
export async function loginWallet(s: Signer) {
  const c = await call<{ nonce: string; message: string }>(`/api/auth/challenge?address=${s.address}`);
  let signature: string;
  try { signature = await s.signMessage(c.message); } catch { throw new Error(err("login")); }
  return call("/api/auth/wallet", put({ address: s.address, nonce: c.nonce, signature, ...(s.kind === "local" ? { demo: true } : {}) }, "POST"));
}
export async function registerGuests(signers: Signer[]) {
  const guests = await Promise.all(signers.map(async (s) => ({ address: s.address, signature: await s.signMessage("CENAME guest demo" + String.fromCharCode(10) + s.address) })));
  return call("/api/demo", put({ guests }, "POST"));
}
export const loginGoogle = (credential: string) => call("/api/auth/google", put({ credential }, "POST"));
export const getProfile = (slug: string) => call<ProfileView>(`/api/profiles/${slug}`);
export const checkSlug = (slug: string) => call<{ available: boolean }>(`/api/profiles/check/${slug}`);
async function signed(p: Artist, signer: Signer | null, method: string): Promise<RequestInit> {
  const body = JSON.stringify(p);
  const headers: Record<string, string> = { "content-type": "application/json", ...(signer?.kind === "local" ? { "x-cename-demo": "1" } : {}) };
  if (signer && (signer.kind !== "embedded" && signer.kind !== "passkey")) {
    const d = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body)))].map((x) => x.toString(16).padStart(2, "0")).join("");
    try { headers["x-cename-sig"] = await signer.signMessage(`CENAME profile\n${p.slug}\n${d}`); } catch { throw new Error(err("login")); }
  }
  return { method, headers, body };
}
export const createProfile = async (p: Artist, s: Signer | null) => call<{ slug: string }>("/api/profiles", await signed(p, s, "POST"));
export const saveProfile = async (p: Artist, s: Signer | null) => call(`/api/profiles/${p.slug}`, await signed(p, s, "PUT"));
export const loginPassword = (username: string, password: string, mode: "signin" | "signup") => call<{ address: string }>("/api/auth/password", put({ username, password, mode }, "POST"));
export function embeddedSigner(address: string): Signer {
  return {
    address, kind: "embedded",
    sign: async (xdr) => (await call<{ xdr: string }>("/api/wallet/sign", put({ xdr }, "POST"))).xdr,
    signMessage: async () => { throw new Error(err("login")); },
  };
}
export type Notif = { email: string; emailOn: boolean; push: number };
export const getNotif = () => call<Notif>("/api/notify/settings");
export const setNotif = (n: { email: string; emailOn: boolean }) => call<Notif>("/api/notify/settings", put(n));
export type ContactEmail = { email: string; emailOn: boolean; google: boolean };
export const getContactEmail = () => call<ContactEmail>("/api/contact-email");
export const setContactEmail = (b: { email: string; emailOn?: boolean; lang?: string }) => call<ContactEmail>("/api/contact-email", put(b));
export const pushSubscribe = (sub: PushSubscriptionJSON) => call("/api/notify/push", put(sub, "POST"));
export const notifyCommission = (id: number) => call("/api/notify/commission", put({ id }, "POST")).catch(() => null);
export type InboxKind = "commissioned" | "accepted" | "sketches" | "sketches_ok" | "jpg" | "finals" | "cert" | "review" | "extension" | "extension_ok" | "extension_no";
export type InboxItem = { id: string; at: number; kind: InboxKind; title: string; href: string; read: boolean; commissionId: number };
export type Inbox = { items: InboxItem[]; unread: number; push: number };
export const getInbox = () => call<Inbox>("/api/inbox");
export const readInbox = (body: { id?: string; all?: boolean }) => call<Inbox>("/api/inbox", put(body, "POST"));
export const notifyEvent = (id: number, kind: InboxKind) => call("/api/notify/event", put({ id, kind }, "POST")).catch(() => null);
const nameCache = new Map<string, Promise<{ slug: string; name: string } | null>>();
export const byAddress = (a: string) => {
  if (!nameCache.has(a)) nameCache.set(a, call<{ slug: string; name: string } | null>(`/api/profiles/by-address/${a}`).catch(() => null));
  return nameCache.get(a)!;
};

export async function upload(file: File, onProgress?: (done: number) => void): Promise<string> {
  const bmp = await createImageBitmap(file).catch(() => null);
  let blob: Blob = file;
  if (bmp) {
    const k = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    blob = await new Promise<Blob>((res) => c.toBlob((b) => res(b || file), "image/webp", 0.85));
  }
  const type = blob.type || "image/webp";
  if (!IMAGE_TYPES.test(type)) throw new ApiError(err("bad_type"), "bad_type");
  if (blob.size > LIMITS.imageBytes) throw new ApiError(err("too_big"), "too_big");
  return new Promise<string>((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open("POST", "/api/upload");
    x.setRequestHeader("content-type", type);
    x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(e.loaded / e.total); };
    x.onerror = x.ontimeout = () => reject(new ApiError(err("network"), "network"));
    x.onload = () => {
      let j: any = {}; try { j = JSON.parse(x.responseText); } catch {}
      if (x.status >= 200 && x.status < 300 && j.url) return resolve(j.url);
      const code = String(j.error || "upload");
      reject(new ApiError(err(["bad_type", "too_big", "login"].includes(code) ? code : "upload"), code));
    };
    x.send(blob);
  });
}

export type JournalEntry = { at: number; kind: "note" | "sketch" | "progress" | "registry"; text: string; img?: string; hash?: string };
export const getJournal = (id: number) => call<{ entries: JournalEntry[] }>(`/api/journal/${id}`).then((r) => r.entries);
export const postJournal = (id: number, e: Omit<JournalEntry, "at">) => call<{ entries: JournalEntry[] }>(`/api/journal/${id}`, put(e, "POST")).then((r) => r.entries);

export type Card = import("./directory").DirCard;
export type Follows = { slugs: string[]; session: boolean; profiles?: Card[] };
export const getFollows = () => call<Follows>("/api/follows");
export const follow = (slug: string) => call<Follows>(`/api/follows/${slug}`, { method: "POST" });
export const unfollow = (slug: string) => call<Follows>(`/api/follows/${slug}`, { method: "DELETE" });
export const directory = () => call<{ profiles: Card[] }>("/api/profiles").then((r) => r.profiles);

export type ReviewItem = { id: string; sample?: boolean; name: string; type: string; typeEn?: string; img: string; date: string; stars: number; text: string; textEn?: string; commissionId?: number };
export const getReviews = (slug: string) => call<{ items: ReviewItem[] }>(`/api/reviews/${slug}`);
export async function putReview(slug: string, body: { commissionId: number; stars: number; text: string }, signer?: Signer | null) {
  const payload: any = { ...body };
  if (signer && (signer.kind !== "embedded" && signer.kind !== "passkey")) {
    const d = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body.text)))].map((x) => x.toString(16).padStart(2, "0")).join("");
    payload.address = signer.address;
    try { payload.signature = await signer.signMessage(`CENAME review\n${slug}\n${body.commissionId}\n${body.stars}\n${d}`); } catch { }
  }
  return call(`/api/reviews/${slug}`, guestPut(payload, signer));
}
export type Shipping = "none" | "coordinate";
export type TermsSnap = { slug?: string; hash: string; text?: string; at?: number; shipping?: Shipping };
export const getCommissionTerms = (id: number) => call<TermsSnap | null>(`/api/commissions/${id}/terms`);
export type PriceQuote = import("./currency").SavedPrice & { id: string; total: string; royaltyBps: number };
export const priceQuote = (body: { slug: string; typeId: string; artist: string; collector: string }) => call<PriceQuote>("/api/price-quote", put(body, "POST"));
export const getCommissionPrice = (id: number) => call<{ price: import("./currency").SavedPrice | null }>(`/api/commissions/${id}/price`).then((r) => r.price).catch(() => null);

export async function saveCommissionTerms(id: number, body: { hash: string; text: string; slug: string; shipping?: Shipping; quoteId?: string }, signer?: Signer | null) {
  const payload: any = { ...body };
  if (signer && (signer.kind !== "embedded" && signer.kind !== "passkey")) {
    payload.address = signer.address;
    try { payload.signature = await signer.signMessage(`CENAME terms\n${id}\n${body.hash}`); } catch {}
  }
  return call(`/api/commissions/${id}/terms`, guestPut(payload, signer, "POST")).catch(() => null);
}

export type Donor = { rank: number; amount: number; name?: string; slug?: string; address: string; hash: string };
export const donations = (slug: string) => call<{ donors: Donor[] }>(`/api/donations/${slug}`);
export const recordDonation = (hash: string) => call<{ ok: boolean }>("/api/donations", put({ hash }, "POST")).catch(() => null);

export const blogPosts = () => call<{ posts: PostCard[] }>("/api/blog/posts").then((r) => r.posts);
export const blogPost = (slug: string) => call<Post>(`/api/blog/posts/${encodeURIComponent(slug)}`);
export const blogAdminList = () => call<{ posts: AdminCard[] }>("/api/blog/admin").then((r) => r.posts);
export const blogAdminGet = (id: string) => call<AdminPost>(`/api/blog/admin/${id}`);
export const blogAdminCreate = (f: PostFields) => call<AdminPost>("/api/blog/admin", put(f, "POST"));
export const blogAdminSave = (id: string, f: PostFields, rev: number) => call<AdminPost>(`/api/blog/admin/${id}`, put({ ...f, rev }));
export const blogAdminPublish = (id: string, f: PostFields, rev: number) => call<AdminPost>(`/api/blog/admin/${id}/publish`, put({ ...f, rev }, "POST"));
export const blogAdminUnpublish = (id: string, rev: number) => call<AdminPost>(`/api/blog/admin/${id}/unpublish`, put({ rev }, "POST"));

export async function uploadBlogImage(file: File, opts: { max: number; type: "image/jpeg" | "image/webp" }): Promise<string> {
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) throw new ApiError(err("bad_type"), "bad_type");
  const k = Math.min(1, opts.max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bmp, 0, 0, c.width, c.height);
  let blob: Blob | null = null;
  for (const q of [0.82, 0.7, 0.58, 0.46]) {
    blob = await new Promise<Blob | null>((res) => c.toBlob(res, opts.type, q));
    if (blob && blob.size <= 350 * 1024) break;
  }
  if (!blob || !IMAGE_TYPES.test(blob.type)) throw new ApiError(err("upload"), "upload");
  const r = await fetch("/api/blog/admin/upload", { method: "POST", credentials: "same-origin", headers: { "content-type": blob.type }, body: blob }).catch(() => null);
  const j: any = r ? await r.json().catch(() => ({})) : {};
  if (!r?.ok || !j.url) throw new ApiError(err(r ? String(j.error || "upload") : "network"), String(j.error || "upload"));
  return j.url as string;
}

export type OriginalSaved = { sha256: string; url: string; cid: string | null; ipfs: string | null; type: string; size: number };
export async function uploadOriginal(file: File, sha256: string, preview = ""): Promise<OriginalSaved> {
  if (file.size > 25 * 1024 * 1024) throw new ApiError(err("too_big"), "too_big");
  let r: Response;
  try {
    r = await fetch("/api/upload/original", {
      method: "POST", credentials: "same-origin", body: file,
      headers: { "content-type": "application/octet-stream", "x-sha256": sha256, "x-file-name": encodeURIComponent(file.name || ""), "x-preview-url": preview },
    });
  } catch { throw new ApiError(err("network"), "network"); }
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) { const code = String(j.error || "upload"); throw new ApiError(err(["bad_type", "too_big", "login"].includes(code) ? code : "upload"), code); }
  return j as OriginalSaved;
}
export const prepareFinals = (id: number, url: string, hash: string) => call<{ url: string; hash: string }>("/api/storage/finals", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, url, hash }) });
export const storageSettled = (id: number) => call("/api/storage/settled", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => null);
export type CertStorage = { sha256: string; metadata: string | null; original: string | null; preview: string; originalUrl: string; gateway: string | null; environment: string };
export const getCertStorage = (contract: string, certId: number) => call<CertStorage>(`/api/storage/certificate/${contract}/${certId}`).catch(() => null);
export const getIpfsPreview = (cid: string) => call<{ preview: string; sha256: string; original: string | null; originalUrl: string }>(`/api/storage/preview?cid=${encodeURIComponent(cid)}`).catch(() => null);
