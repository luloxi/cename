import test from "node:test";
import assert from "node:assert/strict";
import { parseMarkdown, parseInline, safeHref, safeSrc, plainText } from "./markdown.ts";
import { argDate, groupByMonth, newsletterText, slugify, validPostSlug, isBlogAdminEmail } from "./blog.ts";
import { pathBlocksPrompt } from "./newsletter.ts";

test("headings, paragraphs, quotes and lists", () => {
  const b = parseMarkdown("# Hola\n\nUn **texto** con *énfasis*.\nSigue acá.\n\n> Una cita\n\n- uno\n- dos\n\n1. a\n2. b\n\n---");
  assert.deepEqual(b.map((x) => x.t), ["h", "p", "quote", "ul", "ol", "hr"]);
  const p = b[1] as any;
  assert.equal(p.c.map((n: any) => n.t).join(","), "text,b,text,i,text");
  assert.equal((b[3] as any).items.length, 2);
});
test("links and images keep only safe targets", () => {
  assert.equal(safeHref("javascript:alert(1)"), null);
  assert.equal(safeHref("data:text/html,x"), null);
  assert.equal(safeHref("//evil.com"), null);
  assert.equal(safeHref("https://cename.com.ar/artistas"), "https://cename.com.ar/artistas");
  assert.equal(safeHref("/artistas"), "/artistas");
  assert.equal(safeSrc("http://insecure.com/a.png"), null);
  assert.equal(safeSrc("/media/blog/a.webp"), "/media/blog/a.webp");
  assert.deepEqual(parseInline("[x](javascript:evil)"), [{ t: "text", v: "x" }]);
  assert.deepEqual(parseInline("![a](https://x.com/a.png)"), [{ t: "img", src: "https://x.com/a.png", alt: "a" }]);
});
test("raw HTML stays text", () => {
  const b = parseMarkdown("<script>alert(1)</script>");
  assert.deepEqual(b, [{ t: "p", c: [{ t: "text", v: "<script>alert(1)</script>" }] }]);
});
test("a lone image line becomes a figure", () => {
  assert.deepEqual(parseMarkdown("![pie](/media/blog/a.webp)"), [{ t: "img", src: "/media/blog/a.webp", alt: "pie" }]);
});
test("plainText strips marks", () => {
  assert.equal(plainText("## Hola **mundo** [link](https://x.com)"), "Hola mundo link");
  assert.ok(plainText("a".repeat(400)).length <= 160);
});
test("slugify", () => {
  assert.equal(slugify("¡Cómo encargar una obra! (guía)"), "como-encargar-una-obra-guia");
  assert.equal(slugify("Arte & Stellar"), "arte-y-stellar");
  assert.equal(validPostSlug("editor"), false);
  assert.equal(validPostSlug("mi-articulo-2"), true);
  assert.equal(validPostSlug("Mi Articulo"), false);
});
test("allowlist", () => {
  assert.equal(isBlogAdminEmail("Lucianoolivabianco@gmail.com"), true);
  assert.equal(isBlogAdminEmail("kathonejo@gmail.com"), true);
  assert.equal(isBlogAdminEmail("CenameArgentina@gmail.com "), true);
  assert.equal(isBlogAdminEmail("otra@gmail.com"), false);
  assert.equal(isBlogAdminEmail(undefined), false);
});
test("month appears once per group, in Argentina time", () => {
  const ms = (s: string) => Date.parse(s);
  const posts = [{ published_at: ms("2026-12-11T12:00:00Z") }, { published_at: ms("2026-12-01T05:00:00Z") }, { published_at: ms("2026-12-01T01:00:00Z") }, { published_at: ms("2026-11-20T12:00:00Z") }];
  const g = groupByMonth(posts, (d) => `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}`);
  // 2026-12-01T01:00Z is still 30 November in Buenos Aires
  assert.deepEqual(g.map((x) => [x.key, x.items.length]), [["2026-12", 2], ["2026-11", 2]]);
  assert.equal(argDate(ms("2026-12-01T01:00:00Z")).getUTCDate(), 30);
});
test("newsletter text is title, excerpt and a clean link", () => {
  assert.equal(newsletterText("https://cename.com.ar/", { title: "T", excerpt: "B", slug: "t" }), "T\nB\nhttps://cename.com.ar/blog/t");
  assert.equal(newsletterText("https://cename.com.ar", { title: "T", excerpt: "", slug: "t" }), "T\nhttps://cename.com.ar/blog/t");
});
test("the newsletter modal stays away from the editor", () => {
  assert.equal(pathBlocksPrompt("/blog/editor"), true);
  assert.equal(pathBlocksPrompt("/blog/mi-articulo"), false);
});
