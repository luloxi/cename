import type { D1Like } from "./d1kv.ts";
import type { Artist, Artwork, CommissionType } from "../src/artist.ts";

type DemoEnv = { DB: D1Like };

const fold = (s: unknown) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();

export function namedDemoProfile(p: Partial<Artist> | null | undefined): boolean {
  if (!p) return false;
  const slug = fold(p.slug), name = fold(p.name);
  return /^(demo|prueba|e2e)([_-]|$)/.test(slug) || /^(prueba|e2e)/.test(slug) ||
    /^(artista|artist|coleccionista|collector|titular|holder|usuario|user|perfil|profile) (demo|de demostracion|de prueba)$/.test(name) ||
    ["demo", "demo artist", "demo collector"].includes(name) ||
    flagged(p);
}

function flagged(v: unknown): boolean {
  if (!v || typeof v !== "object") return false;
  const x = v as Record<string, unknown>;
  return x.is_demo === true || x.is_demo === 1 || x.isDemo === true;
}

export function namedDemoItem(item: Partial<CommissionType & Artwork> | null | undefined): boolean {
  if (!item) return false;
  const name = fold(item.name ?? item.title);
  return flagged(item) || /^(obra|encargo|oferta|trabajo) (demo|de demostracion|de prueba)$/.test(name) ||
    /^(demo|test) (work|offer|artwork|commission)$/.test(name) || name === "demo";
}

export const offerKey = (slug: string, t: Pick<CommissionType, "id">) => `offer:${slug}:${t.id}`;
export const workKey = (slug: string, w: Pick<Artwork, "src">) => `work:${slug}:${w.src}`;

export const PUBLIC_PROFILE_FILTER = `NOT EXISTS (
  SELECT 1 FROM demo_data AS d
  WHERE d.is_demo = 1 AND d.key IN (
    kv.key,
    'address:' || COALESCE(json_extract(CASE WHEN json_valid(kv.value) THEN kv.value ELSE '{}' END, '$.address'), '')
  )
)`;

export async function demoMarks(env: DemoEnv, keys: (string | null | undefined | false)[]): Promise<Set<string>> {
  const unique = [...new Set(keys.filter((k): k is string => typeof k === "string" && k.length > 0))];
  if (!unique.length) return new Set();
  const { results } = await env.DB.prepare(
    "SELECT key FROM demo_data WHERE is_demo = 1 AND key IN (SELECT value FROM json_each(?)) LIMIT ?",
  ).bind(JSON.stringify(unique), unique.length).all<{ key: string }>();
  return new Set((results || []).map((r) => r.key));
}

export async function markDemo(env: DemoEnv, keys: string[]): Promise<void> {
  const unique = [...new Set(keys.filter(Boolean))];
  if (!unique.length) return;
  await env.DB.prepare(
    "INSERT OR IGNORE INTO demo_data (key, is_demo) SELECT value, 1 FROM json_each(?) WHERE true",
  ).bind(JSON.stringify(unique)).run();
}

const list = <T,>(v: T[] | undefined | null): T[] => Array.isArray(v) ? v : [];

export async function isDemoProfile(env: DemoEnv, p: Artist): Promise<boolean> {
  const marks = await demoMarks(env, ["profile:" + p.slug, p.address && "address:" + p.address]);
  return marks.size > 0 || namedDemoProfile(p);
}

export async function publicProfiles(env: DemoEnv, profiles: Artist[]): Promise<Artist[]> {
  const keys: string[] = [];
  for (const p of profiles) {
    keys.push("profile:" + p.slug);
    if (p.address) keys.push("address:" + p.address);
    for (const t of list(p.types)) if (t) keys.push(offerKey(p.slug, t));
    for (const w of list(p.works)) if (w) keys.push(workKey(p.slug, w));
  }
  const marks = await demoMarks(env, keys);
  const out: Artist[] = [];
  for (const p of profiles) {
    if (marks.has("profile:" + p.slug) || (p.address && marks.has("address:" + p.address)) || namedDemoProfile(p)) continue;
    out.push({
      ...p,
      types: list(p.types).filter((t) => t && !marks.has(offerKey(p.slug, t)) && !namedDemoItem(t)),
      works: list(p.works).filter((w) => w && !marks.has(workKey(p.slug, w)) && !namedDemoItem(w)),
    });
  }
  return out;
}

export async function recordProfileDemo(env: DemoEnv, p: Artist, guest = false): Promise<void> {
  const keys: string[] = [];
  if (guest || namedDemoProfile(p)) {
    keys.push("profile:" + p.slug);
    if (p.address) keys.push("address:" + p.address);
  }
  for (const t of list(p.types)) if (t && namedDemoItem(t)) keys.push(offerKey(p.slug, t));
  for (const w of list(p.works)) if (w && namedDemoItem(w)) keys.push(workKey(p.slug, w));
  if (!keys.includes("profile:" + p.slug) && p.address && (await demoMarks(env, ["address:" + p.address])).size) {
    keys.push("profile:" + p.slug);
  }
  await markDemo(env, keys);
}
