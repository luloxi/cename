// End-to-end UI test on testnet with demo accounts. Usage: BASE=http://localhost:8788 W=390 node scripts/e2e.mjs
import { chromium } from "playwright";
const BASE = process.env.BASE || "http://localhost:8788";
const W = Number(process.env.W || 390);
const H = W < 600 ? 844 : 900;
const OUT = process.env.OUT || "/workspace/cename-shots";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: H } });
const errs = []; page.on("pageerror", (e) => errs.push(String(e)));
const shot = (n) => page.screenshot({ path: `${OUT}/${W}${process.env.REFUND ? "-reembolso" : ""}-${n}.png`, fullPage: true });
const waitIdle = async () => { await page.waitForSelector(".busy", { state: "detached", timeout: 120000 }).catch(() => {}); await page.waitForTimeout(600); const t = await page.locator(".toast.err").count(); if (t) throw new Error("UI error: " + (await page.locator(".toast.err").innerText())); };
const hashes = [];
const grab = async () => { const h = await page.locator(".toast a").getAttribute("href").catch(() => null); if (h) hashes.push(h); };

await page.goto(BASE); await shot("01-inicio");
await page.getByRole("button", { name: "Usar cuentas de prueba" }).click();
await page.waitForSelector(".busy", { timeout: 5000 }); await waitIdle(); await grab();
await page.waitForFunction(() => /USDC/.test(document.querySelector(".bal")?.textContent || "") && !/Sin/.test(document.querySelector(".bal")?.textContent || ""), null, { timeout: 30000 });
await shot("02-cuentas");
const mins = process.env.REFUND ? "1" : "10";
await page.getByLabel("Plazo de entrega (minutos)").fill(mins);
await page.getByLabel("Monto total (USDC)").fill(process.env.REFUND ? "4" : "10");
if (process.env.REFUND) await page.getByLabel("Qué obra querés").fill("Encargo que vence (demo reembolso)");
await page.getByRole("button", { name: /Encargar y resguardar/ }).click();
await page.waitForURL(/#\/encargo\/\d+/, { timeout: 120000 }); await waitIdle(); await grab();
await shot("03-encargo-creado");
await page.getByRole("tab", { name: "Artista" }).click();
await page.getByRole("button", { name: "Aceptar y cobrar el anticipo" }).click(); await waitIdle(); await grab();
await shot("04-aceptado");
if (process.env.REFUND) {
  await page.getByRole("tab", { name: "Coleccionista" }).click();
  await page.getByRole("button", { name: "Recuperar mi dinero" }).waitFor({ timeout: 120000 });
  await page.getByRole("button", { name: "Recuperar mi dinero" }).click(); await waitIdle(); await grab();
  await shot("05-reembolsado");
} else {
  await page.getByLabel("Link a la obra").fill("https://cename.lulox.com.ar/obra-demo.jpg");
  await page.getByRole("button", { name: "Entregar la obra" }).click(); await waitIdle(); await grab();
  await page.getByRole("tab", { name: "Coleccionista" }).click();
  await shot("05-entregado");
  await page.getByRole("button", { name: "Aprobar y liberar el saldo" }).click(); await waitIdle(); await grab();
  await shot("06-aprobado");
  await page.getByRole("button", { name: "Ver el certificado de origen" }).click();
  await page.waitForSelector(".cert"); await page.getByRole("tab", { name: "Artista" }).click();
  await page.getByLabel("Número de expediente").fill("EX-2026-00000001 (demo)");
  await page.getByRole("button", { name: "Vincular al certificado" }).click(); await waitIdle(); await grab();
  await page.locator("details summary").click();
  await shot("07-certificado");
}
// cursor pointer check on all clickables
const bad = await page.evaluate(() => [...document.querySelectorAll("button:not(:disabled),a,summary,[role=tab]")].filter((e) => getComputedStyle(e).cursor !== "pointer").map((e) => e.outerHTML.slice(0, 80)));
console.log(JSON.stringify({ W, url: page.url(), hashes, errs, noPointer: bad }, null, 1));
await browser.close();
