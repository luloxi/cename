import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCatalog, categoriesOf, filterItems, itemKinds, royaltyOf, royaltySplit, cleanTitle, type MarketCard } from "./market.ts";

const card = (slug: string, types: MarketCard["types"], extra: Partial<MarketCard> = {}): MarketCard => ({ slug, name: slug.toUpperCase(), avatar: "", works: [], types, kinds: [], ...extra });

const katho = card("kathonejo", [
  { id: "boceto", name: "Obra pequeño formato 10x15 cms", medium: "Pintura acrílica hecha a mano", priceUsdc: 44, royaltyPct: 3, img: "/a.webp" },
  { id: "digital", name: "Retrato de tu mascota! 13x18 cms", medium: "Comisiona a tu amigo en acrílico", priceUsdc: 25, royaltyPct: 0 },
  { id: "t87204", name: "Arte editorial ", medium: "Ilustracion digital + tipográfico", priceUsdc: 35, royaltyPct: 5 },
], { works: [{ src: "/w.webp", title: "x" }], kinds: ["retrato", "pintura"] });
const mafi = card("mafi", [
  { id: "boceto", name: "Ilustración simple", medium: "Pintura digital ", priceUsdc: 35, royaltyPct: 10 },
  { id: "obra", name: "Obra original", medium: "Dibujo y pintura digital", priceUsdc: 55, royaltyPct: 10 },
], { works: [{ src: "/m.webp", title: "—" }] });

test("buildCatalog: every real type once, artists interleaved, links to the commission", () => {
  const c = buildCatalog([katho, mafi]);
  assert.equal(c.length, 5);
  assert.deepEqual(c.map((i) => i.slug), ["kathonejo", "mafi", "kathonejo", "mafi", "kathonejo"]);
  assert.equal(new Set(c.map((i) => i.key)).size, 5);
  assert.equal(c[0].href, "/@kathonejo#/encargar/boceto");
  assert.equal(c[0].profileHref, "/@kathonejo");
  assert.equal(c[4].title, "Arte editorial");
  assert.equal(c[1].img, "/m.webp", "falls back to the artist's first work");
  assert.equal(c[0].img, "/a.webp");
});

test("buildCatalog: drops empty prices, duplicate ids and artists without offers", () => {
  const c = buildCatalog([
    card("a", [{ id: "x", name: "X", priceUsdc: 0 }, { id: "y", name: "Y", priceUsdc: 10 }, { id: "y", name: "Y2", priceUsdc: 12 }]),
    card("b", []),
  ]);
  assert.deepEqual(c.map((i) => i.key), ["a/y"]);
});

test("categories come from each offer and only list categories with content", () => {
  const c = buildCatalog([katho, mafi]);
  const cats = categoriesOf(c);
  assert.ok(cats.every((k) => k.count > 0));
  assert.deepEqual(cats.map((k) => k.id).sort(), ["digital", "ilustracion", "pintura", "retrato"]);
  assert.deepEqual(itemKinds({ id: "1", name: "Michi retratos digitales!", medium: "Arte digital", priceUsdc: 22 }, []), ["retrato", "digital"]);
  assert.deepEqual(itemKinds({ id: "1", name: "Algo", medium: "", priceUsdc: 1 }, ["mural", "x"]), ["mural"]);
  assert.deepEqual(itemKinds({ id: "1", name: "Algo", medium: "", priceUsdc: 1 }, []), []);
  for (const k of cats) assert.ok(filterItems(c, k.id).length === k.count);
  assert.equal(filterItems(c, null).length, 5);
  assert.deepEqual(filterItems(c, null, "mafi").map((i) => i.slug), ["mafi", "mafi"]);
});

test("royalties: the artist's percentage is kept as is, never overwritten", () => {
  const c = buildCatalog([katho, mafi]);
  const by = Object.fromEntries(c.map((i) => [i.key, [i.royaltyPct, i.royaltyBps]]));
  assert.deepEqual(by, {
    "kathonejo/boceto": [3, 300],
    "kathonejo/digital": [0, 0],
    "kathonejo/t87204": [5, 500],
    "mafi/boceto": [10, 1000],
    "mafi/obra": [10, 1000],
  });
  assert.deepEqual(royaltyOf(undefined), { royaltyPct: 0, royaltyBps: 0 });
  assert.deepEqual(royaltyOf(7.5), { royaltyPct: 7.5, royaltyBps: 750 });
  assert.deepEqual(royaltyOf(80), { royaltyPct: 50, royaltyBps: 5000 }, "contract caps royalty at 50%");
  assert.deepEqual(royaltyOf(-2), { royaltyPct: 0, royaltyBps: 0 });
});

test("royaltySplit: artist gets exactly the recorded share", () => {
  assert.deepEqual(royaltySplit(100, 1000), { artist: 10, seller: 90 });
  assert.deepEqual(royaltySplit(44, 300), { artist: 1.32, seller: 42.68 });
  assert.deepEqual(royaltySplit(50, 0), { artist: 0, seller: 50 });
  assert.equal(cleanTitle("  Arte   editorial "), "Arte editorial");
});
