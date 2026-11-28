// Screenshots and checks for the share / reviews / terms lote.
// Usage: BASE=https://cename-staging…workers.dev node scripts/shots-lote.mjs
import { chromium } from "playwright";
import fs from "fs";

const BASE = process.env.BASE || "https://cename-staging.lucianoolivabianco.workers.dev";
const OUT = process.env.OUT || "/workspace/cename-shots/v4/deck";
const JSQR = "/tmp/jsqr/package/dist/jsQR.js";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const errs = [];
const report = [];

const waitIdle = async (page) => {
  await page.waitForSelector(".note.busy", { state: "detached", timeout: 180000 }).catch(() => {});
  await page.waitForTimeout(500);
  const err = page.locator(".note.err");
  if (await err.count()) throw new Error("UI error: " + (await err.innerText()));
};

async function decodeQr(page) {
  await page.addScriptTag({ path: JSQR });
  return page.evaluate(() => {
    const c = document.querySelector("canvas.share-qr");
    if (!c) return { error: "no-canvas" };
    const { width, height } = c;
    const data = c.getContext("2d").getImageData(0, 0, width, height);
    const r = globalThis.jsQR(data.data, width, height, { inversionAttempts: "dontInvert" });
    return r ? { text: r.data, w: width, h: height } : { error: "undecodable", w: width, h: height };
  });
}

async function shotShareAndPast(W, theme) {
  const ctx = await browser.newContext({ viewport: { width: W, height: W < 600 ? 844 : 900 }, colorScheme: theme });
  await ctx.addInitScript((t) => { localStorage.setItem("cename.theme", t); localStorage.setItem("cename.lang", "es"); }, theme);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errs.push(`${W}-${theme}: ${e}`));
  await page.goto(BASE + "/@kathonejo");
  await page.waitForSelector(".hero h1", { timeout: 20000 });
  await page.locator(".share-btn").waitFor({ timeout: 20000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/debug-loaded-${W}-${theme}.png` });

  const body = await page.locator("body").innerText();
  if (/Usar como Katho|Mirar como Katho|Use as Katho|Look as Katho/i.test(body)) throw new Error("visible Katho switch still in UI");

  await page.getByRole("button", { name: /Compartir|Share/ }).click();
  await page.waitForSelector(".share-panel");
  await page.waitForTimeout(400);
  const url = `${BASE}/@kathonejo`;
  const qr = await decodeQr(page);
  report.push({ check: `qr-${W}-${theme}`, qr, expected: url });
  if (qr.text !== url) throw new Error(`QR mismatch at ${W} ${theme}: ${JSON.stringify(qr)} expected ${url}`);
  await page.locator(".share-panel").screenshot({ path: `${OUT}/share-${W}-${theme}.png` });
  await page.screenshot({ path: `${OUT}/share-page-${W}-${theme}.png` });

  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  const past = page.locator("#resenas");
  await past.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  if (!/Encargos anteriores|Past commissions/.test(await past.innerText())) throw new Error("past commissions missing");
  await page.locator("#resenas .ex").first().waitFor({ timeout: 15000 });
  if (!/ejemplo|example/i.test(await past.innerText())) throw new Error("example tag missing");
  await past.screenshot({ path: `${OUT}/reviews-${W}-${theme}.png` });

  await page.goto(BASE + "/@kathonejo#/encargar/digital");
  await page.waitForSelector(".letter", { timeout: 15000 });
  await page.waitForTimeout(600);
  const terms = page.locator("details.artist-terms");
  await terms.scrollIntoViewIfNeeded();
  await terms.locator("summary").click();
  await page.waitForTimeout(300);
  const txt = await terms.innerText();
  if (!/primer 25%|first 25%/i.test(txt)) throw new Error("artist terms preview missing default clauses");
  await terms.screenshot({ path: `${OUT}/terms-letter-${W}-${theme}.png` });
  await page.screenshot({ path: `${OUT}/terms-letter-page-${W}-${theme}.png` });

  await ctx.close();
}

if (!process.env.SKIP_UI) {
  for (const W of [390, 1280]) for (const theme of ["light", "dark"]) {
    await shotShareAndPast(W, theme);
    console.log("ok share/reviews/letter", W, theme);
  }
}

// Terms generator + review form: a short-lived test artist (not Katho)
{
  const W = 390, theme = "light";
  const ctx = await browser.newContext({ viewport: { width: W, height: 844 }, colorScheme: theme });
  await ctx.addInitScript(() => { localStorage.setItem("cename.theme", "light"); localStorage.setItem("cename.lang", "es"); });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errs.push(`crear: ${e}`));
  const slug = `prueba${Date.now().toString(36).slice(-5)}`;
  await page.goto(BASE + "/crear");
  await page.waitForTimeout(1000);
  await page.getByRole("button", { name: /Usar una cuenta de prueba|Use a test account/ }).click();
  await page.waitForSelector(".note.busy", { timeout: 8000 });
  await waitIdle(page);
  await page.getByRole("button", { name: /Firmar para entrar|Sign to enter/ }).click();
  await waitIdle(page);
  await page.waitForSelector("text=/paso 1 de 3|step 1 of 3/", { timeout: 20000 });
  await page.getByLabel(/^(Nombre|Name)$/).fill("Lu de Prueba");
  await page.locator(".handle input").fill(slug);
  await page.waitForSelector("text=/¡Libre!|Available!/", { timeout: 15000 });
  await page.getByRole("button", { name: /Seguir|Next/ }).click();
  await page.getByRole("button", { name: /Seguir|Next/ }).click();
  await page.getByRole("button", { name: /Publicar mi perfil|Publish my profile/ }).click();
  await page.waitForURL(new RegExp(`/@${slug}`), { timeout: 30000 });
  await page.waitForSelector(".hero h1");
  await page.goto(BASE + `/@${slug}#/artista`);
  await page.waitForSelector(".terms-fields", { timeout: 20000 });
  await page.locator(".term-modes label").filter({ hasText: /Armarlos con el generador|Build them with the generator/ }).click();
  await page.waitForSelector(".term-builder");
  await page.waitForTimeout(400);
  await page.locator(".terms-fields").screenshot({ path: `${OUT}/terms-generator-390-light.png` });
  // 1280 too
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.waitForTimeout(400);
  await page.locator(".terms-fields").screenshot({ path: `${OUT}/terms-generator-1280-light.png` });

  // Complete one commission so we can shoot the review form
  await page.setViewportSize({ width: 390, height: 844 });
  const prof = await page.evaluate(async (s) => (await fetch(`/api/profiles/${s}`)).json(), slug);
  const typeId = prof.types?.[0]?.id;
  if (!typeId) throw new Error("no commission type on " + slug);
  await page.goto(BASE + `/@${slug}?cuenta=coleccionista#/encargar/${typeId}`);
  await page.waitForSelector(".letter, .sheet.letter", { timeout: 30000 });
  await page.locator(".typed textarea").fill("Una lunita chica para el taller, en rosa suave.");
  await page.getByRole("button", { name: /Firmar y guardar|Sign and hold/ }).click();
  await page.waitForURL(/#\/encargo\/\d+/, { timeout: 180000 });
  await waitIdle(page);
  const ticket = page.url();
  const asArtist = new URL(ticket);
  asArtist.searchParams.set("cuenta", "artista");
  await page.goto(asArtist.toString());
  await page.waitForTimeout(1000);
  await waitIdle(page);
  await page.getByRole("button", { name: /Aceptar el presupuesto|Accept the budget/ }).click();
  await waitIdle(page);
  await page.getByLabel(/Link a la obra|Link to the work/).fill(BASE + "/katho/rosa.webp");
  await page.getByRole("button", { name: /Enviar los bocetos|Send the sketches/ }).click();
  await waitIdle(page);
  const asCol = new URL(page.url());
  asCol.searchParams.set("cuenta", "coleccionista");
  await page.goto(asCol.toString());
  await page.waitForTimeout(800);
  await waitIdle(page);
  await page.getByRole("button", { name: /Aprobar los bocetos|Approve the sketches/ }).click();
  await waitIdle(page);
  const asArt2 = new URL(page.url());
  asArt2.searchParams.set("cuenta", "artista");
  await page.goto(asArt2.toString());
  await page.waitForTimeout(800);
  await waitIdle(page);
  await page.getByLabel(/Link a la obra|Link to the work/).fill(BASE + "/katho/rosa.webp");
  await page.getByRole("button", { name: /Entregar el JPG|Deliver the JPG/ }).click();
  await waitIdle(page);
  await page.getByLabel(/Link a la obra|Link to the work/).fill(BASE + "/katho/rosa.webp");
  await page.getByRole("button", { name: /Entregar los finales|Deliver the finals/ }).click();
  await waitIdle(page);
  const asCol2 = new URL(page.url());
  asCol2.searchParams.set("cuenta", "coleccionista");
  await page.goto(asCol2.toString());
  await page.waitForTimeout(800);
  await waitIdle(page);
  await page.getByRole("button", { name: /Aprobar los finales|Approve the finals/ }).click();
  await waitIdle(page);
  await page.goto(BASE + `/@${slug}?cuenta=coleccionista#resenas`);
  await page.waitForTimeout(2000);
  await page.locator("#resenas").scrollIntoViewIfNeeded();
  await page.waitForSelector(".review-form", { timeout: 30000 });
  await page.locator(".review-form").screenshot({ path: `${OUT}/review-form-390-light.png` });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.waitForTimeout(400);
  await page.locator("#resenas").screenshot({ path: `${OUT}/review-form-1280-light.png` });
  report.push({ check: "review-form", slug });
  await ctx.close();
  console.log("ok generator + review form", slug);
}

await browser.close();
if (errs.length) console.log("page errors:", errs);
console.log(JSON.stringify(report, null, 2));
console.log("deck shots in", OUT);
