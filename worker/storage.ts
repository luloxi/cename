import { Account, Contract, Keypair, TransactionBuilder, Networks, nativeToScVal, rpc, scValToNative } from "@stellar/stellar-sdk";
import { CONTRACT_ID, RPC_URL } from "../src/config.ts";
import { decodeEvidence, encodeEvidence } from "../src/escrow/mapping.ts";
import type { D1KV } from "./d1kv";

export interface StorageEnv {
  MEDIA: R2Bucket;
  KV: D1KV;
  PINATA_JWT?: string;
  STORAGE_ENV?: string;
  PUBLIC_BASE_URL?: string;
}

export const ORIGINAL_MAX_BYTES = 25 * 1024 * 1024;
const GATEWAY = "https://gateway.pinata.cloud/ipfs/";
const ENVS = ["prod", "staging", "staging-tw", "local"];

export const storageScope = (env: StorageEnv) => {
  const s = (env.STORAGE_ENV || "").trim().toLowerCase();
  return /^[a-z0-9-]{1,32}$/.test(s) ? s : "prod";
};

export const sha256hex = async (data: ArrayBuffer | Uint8Array | string) => {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes as BufferSource))].map((x) => x.toString(16).padStart(2, "0")).join("");
};

export function sniffType(b: Uint8Array): { type: string; ext: string } | null {
  const ascii = (o: number, s: string) => s.split("").every((ch, i) => b[o + i] === ch.charCodeAt(0));
  if (b.length >= 8 && b[0] === 0x89 && ascii(1, "PNG")) return { type: "image/png", ext: "png" };
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { type: "image/jpeg", ext: "jpg" };
  if (b.length >= 6 && (ascii(0, "GIF87a") || ascii(0, "GIF89a"))) return { type: "image/gif", ext: "gif" };
  if (b.length >= 12 && ascii(0, "RIFF") && ascii(8, "WEBP")) return { type: "image/webp", ext: "webp" };
  if (b.length >= 12 && ascii(4, "ftyp") && (ascii(8, "avif") || ascii(8, "avis"))) return { type: "image/avif", ext: "avif" };
  if (b.length >= 5 && ascii(0, "%PDF-")) return { type: "application/pdf", ext: "pdf" };
  if (b.length >= 4 && b[0] === 0x50 && b[1] === 0x4b && ((b[2] === 3 && b[3] === 4) || (b[2] === 5 && b[3] === 6) || (b[2] === 7 && b[3] === 8))) return { type: "application/zip", ext: "zip" };
  return null;
}

export const hashOf = (h: string) => {
  const m = /^(?:sha256:)?([a-f0-9]{64})$/i.exec((h || "").trim());
  return m ? m[1].toLowerCase() : "";
};

type OriginalMeta = { sha256: string; type: string; ext: string; name: string; size: number; cid: string; preview: string; by: string; at: number; scope: string };

const origKey = (scope: string, sha: string) => `orig/${scope}/${sha}`;
const refKey = (scope: string, kind: "url" | "cid", id: string) => `origref/${scope}/${kind}/${id}`;

async function readMeta(env: StorageEnv, scope: string, sha: string): Promise<OriginalMeta | null> {
  const head = await env.MEDIA.head(origKey(scope, sha));
  if (!head) return null;
  const m = head.customMetadata || {};
  return { sha256: sha, type: head.httpMetadata?.contentType || "application/octet-stream", ext: m.ext || "bin", name: m.name || "", size: head.size, cid: m.cid || "", preview: m.preview || "", by: m.by || "", at: Number(m.at || 0), scope };
}

async function findOriginal(env: StorageEnv, sha: string): Promise<OriginalMeta | null> {
  if (!sha) return null;
  const own = storageScope(env);
  const first = await readMeta(env, own, sha);
  if (first) return first;
  for (const s of ENVS) if (s !== own) { const m = await readMeta(env, s, sha); if (m) return m; }
  return null;
}

async function writeMeta(env: StorageEnv, m: OriginalMeta) {
  await env.MEDIA.put(refKey(m.scope, "cid", "meta-" + m.sha256), JSON.stringify(m), { httpMetadata: { contentType: "application/json" } });
}

async function pinFile(env: StorageEnv, body: ArrayBuffer | Uint8Array | string, name: string, type: string): Promise<string> {
  if (!env.PINATA_JWT) return "";
  try {
    const fd = new FormData();
    fd.append("network", "public");
    fd.append("file", new Blob([body as BlobPart], { type }), name);
    fd.append("name", name);
    const r = await fetch("https://uploads.pinata.cloud/v3/files", { method: "POST", headers: { authorization: `Bearer ${env.PINATA_JWT}` }, body: fd });
    if (!r.ok) { console.warn(`pinata upload failed status=${r.status}`); return ""; }
    const j: any = await r.json().catch(() => ({}));
    const cid = String(j?.data?.cid || j?.IpfsHash || "");
    return /^[a-zA-Z0-9]{10,120}$/.test(cid) ? cid : "";
  } catch (e) {
    console.warn("pinata upload error", String(e).slice(0, 120));
    return "";
  }
}

const mediaPath = (u: string) => {
  try {
    const url = new URL(u, "https://cename.com.ar");
    if (!url.pathname.startsWith("/media/")) return "";
    const key = decodeURIComponent(url.pathname.slice("/media/".length));
    return key && !key.includes("..") ? key : "";
  } catch { return ""; }
};

async function linkPreview(env: StorageEnv, scope: string, preview: string, sha: string) {
  const key = mediaPath(preview);
  if (key) await env.MEDIA.put(refKey(scope, "url", await sha256hex(key)), sha);
}

export async function storeOriginal(env: StorageEnv, who: string, body: ArrayBuffer, claimed: string, name: string, preview: string): Promise<{ status: number; body: Record<string, unknown> }> {
  if (!body.byteLength) return { status: 400, body: { error: "bad_request" } };
  if (body.byteLength > ORIGINAL_MAX_BYTES) return { status: 413, body: { error: "too_big", limit: ORIGINAL_MAX_BYTES } };
  const kind = sniffType(new Uint8Array(body));
  if (!kind) return { status: 400, body: { error: "bad_type" } };
  const sha = await sha256hex(body);
  const want = hashOf(claimed);
  if (claimed && (!want || want !== sha)) return { status: 400, body: { error: "hash_mismatch", sha256: sha } };
  const scope = storageScope(env);
  const existing = await readMeta(env, scope, sha);
  let cid = existing?.cid || "";
  const safeName = (name || `original.${kind.ext}`).replace(/[^\w.\- ]/g, "").slice(0, 80) || `original.${kind.ext}`;
  if (!cid) cid = await pinFile(env, body, `${scope}-${sha.slice(0, 12)}-${safeName}`, kind.type);
  const prev = mediaPath(preview) ? preview : existing?.preview || "";
  if (!existing) {
    await env.MEDIA.put(origKey(scope, sha), body, {
      httpMetadata: { contentType: kind.type, cacheControl: "public, max-age=31536000, immutable" },
      customMetadata: { ext: kind.ext, name: safeName, cid, preview: mediaPath(prev) ? new URL(prev, "https://cename.com.ar").pathname : "", by: who, at: String(Date.now()), scope },
    });
  } else if ((cid && !existing.cid) || (prev && !existing.preview)) {
    const obj = await env.MEDIA.get(origKey(scope, sha));
    if (obj) await env.MEDIA.put(origKey(scope, sha), await obj.arrayBuffer(), {
      httpMetadata: { contentType: kind.type, cacheControl: "public, max-age=31536000, immutable" },
      customMetadata: { ext: kind.ext, name: existing.name, cid, preview: existing.preview || new URL(prev, "https://cename.com.ar").pathname, by: existing.by, at: String(existing.at), scope },
    });
  }
  if (prev) await linkPreview(env, scope, prev, sha);
  return { status: 200, body: { sha256: sha, url: `/media/${origKey(scope, sha)}`, cid: cid || null, ipfs: cid ? `ipfs://${cid}` : null, type: kind.type, size: body.byteLength, scope } };
}

async function shaFromUrl(env: StorageEnv, url: string): Promise<string> {
  const key = mediaPath(url);
  if (!key) return "";
  const own = storageScope(env);
  if (key.startsWith("orig/")) {
    const sha = key.split("/")[2] || "";
    return /^[a-f0-9]{64}$/.test(sha) ? sha : "";
  }
  for (const s of [own, ...ENVS.filter((x) => x !== own)]) {
    const ref = await env.MEDIA.get(refKey(s, "url", await sha256hex(key)));
    if (ref) return (await ref.text()).trim();
  }
  return "";
}

async function fetchBytes(url: string): Promise<ArrayBuffer | null> {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" || /^(localhost|127\.|10\.|192\.168\.|169\.254\.|\[)/.test(u.hostname)) return null;
    const r = await fetch(u.toString(), { redirect: "follow", signal: AbortSignal.timeout(15000) });
    if (!r.ok) return null;
    const len = Number(r.headers.get("content-length") || 0);
    if (len > ORIGINAL_MAX_BYTES) return null;
    const b = await r.arrayBuffer();
    return b.byteLength <= ORIGINAL_MAX_BYTES ? b : null;
  } catch { return null; }
}

async function storeFetched(env: StorageEnv, bytes: ArrayBuffer, name: string, preview: string): Promise<string> {
  const sha = await sha256hex(bytes);
  const scope = storageScope(env);
  if (!(await readMeta(env, scope, sha))) {
    const kind = sniffType(new Uint8Array(bytes)) || { type: "application/octet-stream", ext: "bin" };
    const cid = await pinFile(env, bytes, `${scope}-${sha.slice(0, 12)}-${name}`, kind.type);
    await env.MEDIA.put(origKey(scope, sha), bytes, {
      httpMetadata: { contentType: kind.type, cacheControl: "public, max-age=31536000, immutable" },
      customMetadata: { ext: kind.ext, name, cid, preview: mediaPath(preview) ? new URL(preview, "https://cename.com.ar").pathname : "", by: "link", at: String(Date.now()), scope },
    });
  }
  if (mediaPath(preview)) await linkPreview(env, scope, preview, sha);
  return sha;
}

export async function resolveDelivery(env: StorageEnv, url: string, hash: string): Promise<{ url: string; hash: string }> {
  const claimed = hashOf(hash);
  let sha = await shaFromUrl(env, url);
  if (sha) {
    if (claimed && claimed !== sha) throw new Error("hash_mismatch");
    return { url, hash: "sha256:" + sha };
  }
  if (claimed && (await findOriginal(env, claimed))) return { url, hash: "sha256:" + claimed };
  let bytes: ArrayBuffer | null = null;
  const key = mediaPath(url);
  if (key) {
    const obj = await env.MEDIA.get(key);
    if (obj) bytes = await obj.arrayBuffer();
  } else if (/^https:\/\//i.test(url)) {
    bytes = await fetchBytes(url);
  }
  if (!bytes) {
    if (claimed) return { url, hash: "sha256:" + claimed };
    if (hash.startsWith("url:") || !hash) return { url, hash: "sha256:" + (await sha256hex(url)) };
    return { url, hash };
  }
  sha = await storeFetched(env, bytes, "linked", url);
  if (claimed && claimed !== sha && !hash.startsWith("url:")) throw new Error("hash_mismatch");
  return { url, hash: "sha256:" + sha };
}

async function readContract(contractId: string, method: string, ...args: any[]): Promise<any> {
  const server = new rpc.Server(RPC_URL);
  const tx = new TransactionBuilder(new Account(Keypair.random().publicKey(), "0"), { fee: "100", networkPassphrase: Networks.TESTNET })
    .addOperation(new Contract(contractId).call(method, ...args)).setTimeout(30).build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(sim.error.slice(0, 160));
  return scValToNative(sim.result!.retval);
}

type CertRef = { sha256: string; metadataCid: string; originalCid: string; preview: string; scope: string; commissionId: number; escrow: string };

async function saveCertRef(env: StorageEnv, certContract: string, certId: number, ref: CertRef) {
  const body = JSON.stringify(ref);
  await env.MEDIA.put(`certref/${certContract}/${certId}.json`, body, { httpMetadata: { contentType: "application/json" } });
  if (ref.metadataCid) await env.MEDIA.put(refKey(ref.scope, "cid", ref.metadataCid), body, { httpMetadata: { contentType: "application/json" } });
}

export async function anchorCertificate(env: StorageEnv, certContract: string, input: { commissionId: number; escrow: string; artist: string; collector: string; title: string; url: string; hash: string; txs: Record<string, string>; amount?: string; royaltyBps?: number }): Promise<{ url: string; hash: string; certId: number; ref: CertRef | null }> {
  const scope = storageScope(env);
  let sha = hashOf(input.hash) || (await shaFromUrl(env, input.url));
  let original = sha ? await findOriginal(env, sha) : null;
  let preview = input.url;
  if (!original && sha === "") {
    try {
      const fixed = await resolveDelivery(env, input.url, input.hash);
      sha = hashOf(fixed.hash);
      original = sha ? await findOriginal(env, sha) : null;
    } catch { }
  }
  if (original && !original.cid && env.PINATA_JWT) {
    const obj = await env.MEDIA.get(origKey(original.scope, original.sha256));
    if (obj) {
      const cid = await pinFile(env, await obj.arrayBuffer(), `${original.scope}-${original.sha256.slice(0, 12)}-${original.name || "original"}`, original.type);
      if (cid) original = { ...original, cid };
    }
  }
  if (original?.preview) preview = original.preview;
  const hash = sha ? "sha256:" + sha : input.hash;
  let url = input.url;
  let ref: CertRef | null = null;
  if (env.PINATA_JWT && original) {
    const metadata = {
      name: input.title,
      description: "CENAME certificate of origin, Stellar testnet",
      image: original.cid ? `ipfs://${original.cid}` : preview,
      original: { ipfs: original.cid ? `ipfs://${original.cid}` : null, sha256: original.sha256, type: original.type, size: original.size, name: original.name },
      preview,
      sha256: original.sha256,
      commission_id: input.commissionId,
      escrow: input.escrow,
      artist: input.artist,
      collector: input.collector,
      amount: input.amount ?? null,
      royalty_bps: input.royaltyBps ?? null,
      transactions: input.txs,
      environment: scope,
      network: "stellar:testnet",
      certificate_contract: certContract,
    };
    const metadataCid = await pinFile(env, JSON.stringify(metadata, null, 2), `${scope}-certificate-${input.escrow || input.commissionId}.json`, "application/json");
    if (metadataCid) {
      url = `ipfs://${metadataCid}`;
      ref = { sha256: original.sha256, metadataCid, originalCid: original.cid, preview, scope, commissionId: input.commissionId, escrow: input.escrow };
      await env.MEDIA.put(`certmeta/${scope}/${metadataCid}.json`, JSON.stringify(metadata), { httpMetadata: { contentType: "application/json" } });
    }
  }
  let certId = 0;
  try { certId = Number(await readContract(certContract, "cert_count")) || 0; } catch { }
  return { url, hash, certId, ref: ref ?? (original ? { sha256: original.sha256, metadataCid: "", originalCid: original.cid, preview, scope, commissionId: input.commissionId, escrow: input.escrow } : null) };
}

export async function finishCertificate(env: StorageEnv, certContract: string, minted: number, ref: CertRef | null) {
  if (!ref) return;
  if (minted > 0) { await saveCertRef(env, certContract, minted, ref); return; }
  const before = minted;
  let after = 0;
  try { after = Number(await readContract(certContract, "cert_count")) || 0; } catch { }
  let id = after > before ? after : before + 1;
  if (ref.escrow) {
    for (let i = after; i >= Math.max(1, after - 8); i--) {
      try {
        const e = String(await readContract(certContract, "cert_escrow", nativeToScVal(i, { type: "u32" })) || "");
        if (e === ref.escrow) { id = i; break; }
      } catch { break; }
    }
  }
  await saveCertRef(env, certContract, id, ref);
}

export async function prepareOwnFinals(env: StorageEnv, commissionId: number, url: string, hash: string): Promise<{ url: string; hash: string }> {
  const fixed = await resolveDelivery(env, url, hash);
  let c: any = null;
  try { c = await readContract(CONTRACT_ID, "get", nativeToScVal(commissionId, { type: "u32" })); } catch { }
  const r = await anchorCertificate(env, CONTRACT_ID, {
    commissionId, escrow: CONTRACT_ID, artist: String(c?.artist || ""), collector: String(c?.collector || ""), title: String(c?.title || ""),
    url: fixed.url, hash: fixed.hash, txs: {}, amount: c?.total != null ? String(c.total) : undefined, royaltyBps: c?.royalty_bps != null ? Number(c.royalty_bps) : undefined,
  });
  if (r.ref) {
    const scope = storageScope(env);
    await env.MEDIA.put(`certpending/${scope}/${commissionId}.json`, JSON.stringify({ ...r.ref, before: r.certId }), { httpMetadata: { contentType: "application/json" } });
    if (r.ref.metadataCid) await env.MEDIA.put(refKey(scope, "cid", r.ref.metadataCid), JSON.stringify(r.ref), { httpMetadata: { contentType: "application/json" } });
  }
  return { url: r.url.startsWith("ipfs://") ? r.url : fixed.url, hash: r.hash };
}

export async function settleOwnCertificate(env: StorageEnv, commissionId: number) {
  const scope = storageScope(env);
  const obj = await env.MEDIA.get(`certpending/${scope}/${commissionId}.json`);
  if (!obj) return;
  const pending = JSON.parse(await obj.text());
  let c: any = null;
  try { c = await readContract(CONTRACT_ID, "get", nativeToScVal(commissionId, { type: "u32" })); } catch { return; }
  const certId = Number(c?.cert_id || 0);
  if (certId > 0) await saveCertRef(env, CONTRACT_ID, certId, pending);
}

export async function certificateStorage(env: StorageEnv, certContract: string, certId: number): Promise<Record<string, unknown> | null> {
  const obj = await env.MEDIA.get(`certref/${certContract}/${certId}.json`);
  if (!obj) return null;
  const ref = JSON.parse(await obj.text()) as CertRef;
  return {
    sha256: ref.sha256,
    metadata: ref.metadataCid ? `ipfs://${ref.metadataCid}` : null,
    original: ref.originalCid ? `ipfs://${ref.originalCid}` : null,
    preview: ref.preview,
    originalUrl: `/media/${origKey(ref.scope, ref.sha256)}`,
    gateway: ref.metadataCid ? GATEWAY + ref.metadataCid : null,
    environment: ref.scope,
  };
}

export async function ipfsPreview(env: StorageEnv, cid: string): Promise<Record<string, unknown> | null> {
  if (!/^[a-zA-Z0-9]{10,120}$/.test(cid)) return null;
  const own = storageScope(env);
  for (const s of [own, ...ENVS.filter((x) => x !== own)]) {
    const obj = await env.MEDIA.get(refKey(s, "cid", cid));
    if (obj) {
      const ref = JSON.parse(await obj.text()) as CertRef;
      return { preview: ref.preview, sha256: ref.sha256, original: ref.originalCid ? `ipfs://${ref.originalCid}` : null, originalUrl: `/media/${origKey(ref.scope, ref.sha256)}` };
    }
  }
  return null;
}

export { encodeEvidence };
