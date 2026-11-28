// End-to-end UI test on testnet with demo accounts.
// Usage: BASE=https://cename.lulox.com.ar W=390 [REFUND=1] node scripts/e2e.mjs
import { chromium } from "playwright";
const BASE = process.env.BASE || "http://localhost:8788";
const W = Number(process.env.W || 390);
const REFUND = !!process.env.REFUND;
const OUT = process.env.OUT || "/workspace/cename-shots/v2";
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
const role = (r) => page.getByRole("tab", { name: r }).click();

await page.goto(BASE); await page.waitForTimeout(1500); await shot("01-perfil");
await page.locator(".work").first().click(); await page.waitForSelector(".lightbox"); await shot("02-obra");
await page.getByRole("button", { name: "cerrar" }).click();
await page.getByRole("button", { name: "entrar para encargar" }).click();
await page.getByRole("button", { name: "Usar cuentas de prueba" }).click();
await page.waitForSelector(".note.busy", { timeout: 5000 }); await waitIdle(); await grab();
await page.waitForFunction(() => /\d USDC/.test(document.querySelector(".bar .chip.mono")?.textContent || ""), null, { timeout: 30000 });
await page.locator(".type", { hasText: REFUND ? "Boceto mágico" : "Conejito digital" }).click();
await page.locator(".typed textarea").fill(REFUND ? "Un conejito express para probar el reembolso." : "Un conejito que me acompañe en el estudio, con colores de atardecer y una luna chiquita.");
await shot("03-carta");
await page.getByRole("button", { name: /Firmar y guardar/ }).click();
await page.waitForURL(/#\/encargo\/\d+/, { timeout: 180000 }); await waitIdle(); await grab();
await shot("04-encargo");
await role("Katho");
await page.getByRole("button", { name: "Aceptar y cobrar el anticipo" }).click(); await waitIdle(); await grab();
if (REFUND) {
  await role("Coleccionista");
  await page.getByRole("button", { name: "Recuperar mi dinero" }).waitFor({ timeout: 240000 });
  await page.getByRole("button", { name: "Recuperar mi dinero" }).click(); await waitIdle(); await grab();
  await shot("05-reembolsado");
} else {
  await shot("05-aceptado");
  await page.getByLabel("Link a la obra").fill("https://cename.lulox.com.ar/katho/conejos-amarillos.webp");
  await page.getByRole("button", { name: "Entregar la obra" }).click(); await waitIdle(); await grab();
  await role("Coleccionista");
  await shot("06-entregada");
  await page.getByRole("button", { name: "Aprobar la obra" }).click(); await waitIdle(); await grab();
  await page.getByRole("button", { name: "Ver el certificado de origen" }).click();
  await page.waitForSelector(".cert"); await role("Katho");
  await page.getByLabel("Número de expediente").fill("EX-2026-00000002 (demo)");
  await page.getByRole("button", { name: "Unir al certificado" }).click(); await waitIdle(); await grab();
  await shot("07-certificado");
  // artist mode: change a price locally and see it on the profile
  await page.goto(BASE + "/#/artista"); await page.waitForSelector("fieldset");
  await page.locator("fieldset").nth(1).getByLabel("Valor (USDC)").fill("6");
  await page.getByRole("button", { name: "Guardar en este navegador" }).click();
  await shot("08-modo-artista");
  await page.goto(BASE + "/#/"); await page.waitForTimeout(800);
  const shown = await page.locator(".type", { hasText: "Conejito digital" }).innerText();
  if (!/6 USDC/.test(shown)) throw new Error("artist mode value not applied: " + shown);
  await page.goto(BASE + "/#/artista"); await page.getByRole("button", { name: "Descartarlos" }).click();
  await page.goto(BASE + "/#/"); await page.waitForTimeout(500); await shot("09-perfil-con-encargos");
}
const bad = await page.evaluate(() => [...document.querySelectorAll("button:not(:disabled),a,summary,[role=tab],.work,.type")].filter((e) => getComputedStyle(e).cursor !== "pointer").map((e) => e.outerHTML.slice(0, 80)));
console.log(JSON.stringify({ W, REFUND, url: page.url(), hashes, errs, noPointer: bad }, null, 1));
await browser.close();
