import { test } from "node:test";
import assert from "node:assert/strict";
import { KATHO, checkProfile, kindsOf, type Artist } from "./artist.ts";
import { coverOf, filterCards, kindsInUse, orderCards, priceFrom, type DirCard } from "./directory.ts";

const card = (slug: string, o: Partial<DirCard> = {}): DirCard => ({ slug, name: slug, avatar: "", tagline: "", place: "", works: [], types: [{ id: "a", name: "Obra", priceUsdc: 10, color: "sol" }], kinds: [], ...o });
const work = { src: "/media/x.webp", title: "x" };

test("kindsOf: chosen kinds win, else they are inferred from the offers", () => {
  assert.deepEqual(kindsOf({ kinds: ["mural"], types: [{ name: "Retrato", medium: "óleo" }] }), ["mural"]);
  assert.deepEqual(kindsOf({ types: [{ name: "Retrato en conejo", medium: "acuarela y lápices" }] }), ["retrato", "pintura"]);
  assert.deepEqual(kindsOf({ types: [{ name: "Logo", medium: "Diseño gráfico" }, { name: "Catálogo", medium: "" }] }), ["diseno"]);
  assert.deepEqual(kindsOf({ kinds: ["inventado"], types: [] }), []);
});

test("kindsOf: Katho gets her kinds without touching her data", () => {
  assert.deepEqual(kindsOf(KATHO), ["retrato", "ilustracion", "pintura", "digital"]);
});

test("checkProfile: kinds are optional, known ids only, at most 5, no repeats", () => {
  const base = { ...KATHO } as Artist;
  assert.equal(checkProfile({ ...base, kinds: ["mural", "retrato"] }), null);
  assert.equal(checkProfile({ ...base, kinds: [] }), null);
  assert.equal(checkProfile({ ...base, kinds: ["nada"] })?.path, "kinds");
  assert.equal(checkProfile({ ...base, kinds: ["mural", "mural"] })?.path, "kinds");
  assert.deepEqual(checkProfile({ ...base, kinds: ["mural", "retrato", "pintura", "digital", "comic", "tatuaje"] }), { path: "kinds", rule: "count", limit: 5 });
  assert.equal(checkProfile({ ...base, kinds: "mural" as any })?.path, "kinds");
});

test("filterCards: matches name, kind of work (any language, no accents) and offer names; every word must hit", () => {
  const cs = [
    card("ana", { name: "Ana Pintora", kinds: ["pintura", "retrato"], place: "Rosario" }),
    card("beto", { name: "Beto", kinds: ["escultura"], types: [{ id: "b", name: "Busto en arcilla", medium: "cerámica", priceUsdc: 50, color: "sol" }] }),
    card("cleo", { name: "Cleo Ilustra", kinds: ["ilustracion"] }),
  ];
  const slugs = (q: string, k: string | null = null) => filterCards(cs, q, k).map((c) => c.slug);
  assert.deepEqual(slugs(""), ["ana", "beto", "cleo"]);
  assert.deepEqual(slugs("ana"), ["ana"]);
  assert.deepEqual(slugs("ILUSTRACIÓN"), ["cleo"]);
  assert.deepEqual(slugs("portrait"), ["ana"]);
  assert.deepEqual(slugs("arcilla"), ["beto"]);
  assert.deepEqual(slugs("retrato rosario"), ["ana"]);
  assert.deepEqual(slugs("retrato beto"), []);
  assert.deepEqual(slugs("", "escultura"), ["beto"]);
  assert.deepEqual(slugs("ana", "escultura"), []);
});

test("kindsInUse: only kinds somebody has, most common first", () => {
  const cs = [card("a", { kinds: ["mural"] }), card("b", { kinds: ["retrato", "mural"] }), card("c", { kinds: ["retrato", "mural", "tatuaje"] })];
  assert.deepEqual(kindsInUse(cs), [{ id: "retrato", count: 2 }, { id: "mural", count: 3 }, { id: "tatuaje", count: 1 }].sort((x, y) => y.count - x.count));
});

test("orderCards: artists with works come first and nobody is pinned to the top", () => {
  const withWorks = ["a", "b", "c", "d", "e", "f"].map((s) => card(s, { works: [work] }));
  const without = ["x", "y"].map((s) => card(s));
  const all = [...without, ...withWorks];
  const o = orderCards(all, "seed1");
  assert.equal(o.length, all.length);
  assert.ok(o.slice(0, 6).every((c) => c.works.length > 0));
  assert.ok(o.slice(6).every((c) => c.works.length === 0));
  assert.deepEqual(orderCards(all, "seed1").map((c) => c.slug), o.map((c) => c.slug), "same seed, same order");
  const firsts = new Set(Array.from({ length: 40 }, (_, i) => orderCards(all, `s${i}`)[0].slug));
  assert.ok(firsts.size >= 4, `first place rotates (saw ${[...firsts]})`);
});

test("coverOf and priceFrom", () => {
  assert.equal(coverOf(card("a", { works: [work] })), "/media/x.webp");
  assert.equal(coverOf(card("a", { types: [{ id: "t", name: "T", priceUsdc: 5, color: "sol", img: "/media/t.webp" }] })), "/media/t.webp");
  assert.equal(coverOf(card("a")), "");
  assert.equal(priceFrom(card("a", { types: [{ id: "1", name: "A", priceUsdc: 30, color: "sol" }, { id: "2", name: "B", priceUsdc: 12.5, color: "sol" }] })), 12.5);
  assert.equal(priceFrom(card("a", { types: [] })), null);
});
