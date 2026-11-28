// End-to-end UI test on testnet with demo accounts.
// Usage: BASE=https://cename.lulox.com.ar W=390 [REFUND=1] node scripts/e2e.mjs
import { chromium } from "playwright";
const BASE = process.env.BASE || "http://localhost:8788";
const W = Number(process.env.W || 390);
const REFUND = !!process.env.REFUND;
const TYPE = process.env.TYPE || (REFUND ? "Boceto mágico" : "Conejito digital");
const OUT = process.env.OUT || "/workspace/cename-shots/v4/katho";
const URL0 = BASE + (REFUND ? "/@kathonejo?demo=1" : "/@kathonejo");
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: W < 600 ? 844 : 900 } });
const errs = []; page.on("pageerror", (e) => errs.push(String(e)));
const shot = (n) => page.screenshot({ path: `${OUT}/${W}${REFUND ? "-reembolso" : ""}-${n}.png`, fullPage: true });
const waitIdle = async () => {
  await page.waitForSelector(".note.busy", { state: "detached", timeout: 180000 }).catch(() => {});
  await page.waitForTimeout(700);
  if (await page.locator(".note.err").count()) throw new Error("UI error: " + (await page.locator(".note.err").innerText()));
};
const hashes = [];
const grab = async () => { const h = await page.locator(".note a").first().getAttribute("href").catch(() => null); if (h) hashes.push(h); };
const role = async (r) => { // hidden path: ?cuenta=artista|coleccionista (no visible role switch)
  const src = String(r instanceof RegExp ? r.source : r);
  const asArtist = !/Coleccionista|Collector/.test(src);
  const u = new URL(page.url());
  u.searchParams.set("cuenta", asArtist ? "artista" : "coleccionista");
  await page.goto(u.toString());
  await page.waitForTimeout(800);
};
const closeNote = async () => { const x = page.locator(".note .x"); if (await x.count()) await x.first().click(); };
// clean viewport shot for the deck (no toasts)
const deck = async (n, sel) => { await closeNote(); if (sel) await page.evaluate((q) => { const e = document.querySelector(q); if (e) scrollTo(0, e.getBoundingClientRect().top + scrollY - 12); }, sel); await page.waitForTimeout(400); await page.screenshot({ path: `${OUT}/deck-${W}-${n}.png` }); };

await page.goto(URL0); await page.waitForTimeout(1500); await shot("01-perfil");
const heroTxt = await page.locator(".hero").innerText();
if (/el link de los artistas|Todas sus redes/.test(heroTxt) || !/Sobre mí/.test(heroTxt) || !/Creer, crear, conectar/.test(heroTxt) || !/LEO Art, Gamma.Stacks 2026/.test(heroTxt)) throw new Error("hero about not as requested");
if (await page.locator("section.about").count()) throw new Error("duplicated about section");
if (!REFUND) { await deck("1-perfil"); await page.evaluate(() => document.querySelector(".gallery").scrollIntoView()); await page.waitForTimeout(600); await page.screenshot({ path: `${OUT}/deck-${W}-2-obras.png` }); await page.evaluate(() => scrollTo(0, 0)); }
await page.locator(".work").first().click(); await page.waitForSelector(".lightbox"); await shot("02-obra");
await page.getByRole("button", { name: "cerrar" }).click();
{
  const u = new URL(page.url());
  u.searchParams.set("invitado", "1");
  await page.goto(u.toString());
}
await page.waitForSelector(".note.busy, .pm-avatar", { timeout: 15000 }); await waitIdle(); await grab();
if (!REFUND && !process.env.SKIP_DONATE) { // SKIP_DONATE keeps the guest's USDC for a pricier commission
  await page.getByRole("button", { name: /^Donar (US\$ )?\d/ }).click(); await waitIdle(); await grab();
  await page.locator(".donate").scrollIntoViewIfNeeded(); await shot("02b-donacion"); await deck("6-donacion", ".donate");
  await page.locator("#free").fill("1,5"); await page.locator(".free button").click(); await waitIdle(); await grab();
}
if (process.env.TOPUP) { // the faucet tops a demo collector up 20 USDC at a time, to 50 at most
  const { Keypair } = await import("@stellar/stellar-sdk");
  const address = Keypair.fromSecret(await page.evaluate(() => JSON.parse(localStorage.getItem("cename.demo") || "{}").collector)).publicKey();
  const res = await page.evaluate(async (a) => (await fetch("/api/faucet", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address: a }) })).status, address);
  if (res !== 200) throw new Error("top-up failed: " + res);
}
if (TYPE === "cheapest") { // the artist edits her prices live; pick whatever the guest can afford
  const prices = await page.locator(".type").evaluateAll((ts) => ts.map((e) => Number((e.innerText.match(/US\$ ([\d.,]+)/) || [])[1]?.replace(".", "").replace(",", ".") || 1e9)));
  await page.locator(".type").nth(prices.indexOf(Math.min(...prices))).click();
} else await page.locator(".type", { hasText: TYPE }).first().click();
await page.locator(".typed textarea").fill(REFUND ? "Un conejito express para probar el reembolso." : "Un conejito que me acompañe en el estudio, con colores de atardecer y una luna chiquita.");
await shot("03-carta"); if (!REFUND) await deck("3-carta", ".letter");
await page.getByRole("button", { name: /Firmar y guardar/ }).click();
await page.waitForURL(/#\/encargo\/\d+/, { timeout: 180000 }); await waitIdle(); await grab();
await shot("04-encargo");
const link = (u) => page.getByLabel("Link a la obra").fill(u);
const click = async (n) => { await page.getByRole("button", { name: n }).click(); await waitIdle(); await grab(); };
await role("Katho");
await click(/Aceptar el presupuesto/);                                   // hito 1 · 25%
await link(BASE + "/katho/manos-conejo.webp"); await click("Enviar los bocetos");
await role("Coleccionista");
await click("Aprobar los bocetos");                                     // hito 2 · 50%
if (REFUND) {
  // partial refund: deadline passes after 2 milestones; the collector recovers the other 50%
  await page.getByRole("button", { name: "Recuperar mi dinero" }).waitFor({ timeout: 240000 });
  await shot("05-vencido");
  await click("Recuperar mi dinero");
  // the refreshed ticket can take a couple of seconds when it reads an external escrow
  await page.waitForFunction(() => /devuelto/i.test(document.querySelector(".ticket-sheet")?.textContent || ""), null, { timeout: 20000 })
    .catch(() => { throw new Error("no partial refund shown"); });
  await shot("06-reembolso-parcial");
} else {
  await shot("05-bocetos-ok");
  await role("Katho");
  await link(BASE + "/katho/conejos-amarillos.webp"); await click("Entregar el JPG"); // hito 3 · 75%
  await page.getByLabel("N.º de expediente o registro DNDA").waitFor(); // the finals form replaces the JPG one after the refresh
  await link(BASE + "/katho/conejos-dorados.webp");
  await page.getByLabel("N.º de expediente o registro DNDA").fill("EX-2026-00000002-APN-DNDA#MJ (demo)");
  await click("Entregar los finales");
  await role("Coleccionista");
  await shot("06-entregada"); await deck("4-ticket", ".milestones");
  await click("Aprobar los finales");                                    // hito 4 · 100% + certificado
  await page.getByRole("button", { name: "Ver el certificado de origen" }).click();
  await page.waitForSelector(".cert"); await role("Katho");
  await page.waitForFunction(() => /DNDA/.test(document.querySelector(".cert ~ .sheet input")?.value || ""), null, { timeout: 15000 }); // pre-filled from the finals step
  await page.getByRole("button", { name: "Unir al certificado" }).click(); await waitIdle(); await grab();
  await shot("07-certificado"); await deck("5-certificado", ".cert");
  // artist mode: change a price locally and see it on the profile (needs the default "Conejito digital" type)
  if (!process.env.TYPE) {
  await page.goto(URL0 + "#/artista"); await page.waitForSelector("fieldset");
  await page.locator("fieldset").nth(1).getByLabel("Valor (US$)").fill("6");
  await page.getByLabel("Entrega (días)").first().fill("7");
  await page.getByRole("button", { name: "Guardar en este navegador" }).click();
  await shot("08-modo-artista");
  await page.goto(URL0 + "#/"); await page.waitForTimeout(800);
  const shown = await page.locator(".type", { hasText: "Conejito digital" }).innerText();
  if (!/US\$ 6/.test(shown)) throw new Error("artist mode value not applied: " + shown);
  if (!/7 días/.test(await page.locator(".type").first().innerText())) throw new Error("days not applied");
  await page.goto(URL0 + "#/artista"); await page.getByRole("button", { name: "Descartarlos" }).click();
  }
  await page.goto(URL0 + "#/"); await page.waitForTimeout(500); await shot("09-perfil-con-encargos");
}
const bad = await page.evaluate(() => [...document.querySelectorAll("button:not(:disabled),a,summary,[role=tab],.work,.type")].filter((e) => getComputedStyle(e).cursor !== "pointer").map((e) => e.outerHTML.slice(0, 80)));
console.log(JSON.stringify({ W, REFUND, url: page.url(), hashes, errs, noPointer: bad }, null, 1));
await browser.close();
