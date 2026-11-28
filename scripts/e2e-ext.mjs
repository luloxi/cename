// Studio journal + official extension on testnet (Katho's profile, ?demo=1 → 2-minute deadline).
// The artist writes a note and uploads a sketch, asks for +1 day; the collector accepts it on-chain;
// after the original 2 minutes pass, the refund is still NOT offered (it respects the extended deadline).
// Usage: BASE=… W=390 node scripts/e2e-ext.mjs
import { chromium } from "playwright";
const BASE = process.env.BASE, W = Number(process.env.W || 390), OUT = process.env.OUT || "/workspace/cename-shots/v4/prorroga";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: W < 600 ? 844 : 900 } });
const errs = []; page.on("pageerror", (e) => errs.push(String(e)));
const shot = (n) => page.screenshot({ path: `${OUT}/${W}-${n}.png`, fullPage: true });
const closeNote = async () => { const x = page.locator(".note .x"); if (await x.count()) await x.first().click(); };
const deck = async (n, sel) => { await closeNote(); await page.evaluate((q) => { const e = document.querySelector(q); if (e) scrollTo(0, e.getBoundingClientRect().top + scrollY - 12); }, sel); await page.waitForTimeout(400); await page.screenshot({ path: `${OUT}/deck-${W}-${n}.png` }); };
const waitIdle = async () => { await page.waitForSelector(".note.busy", { state: "detached", timeout: 180000 }).catch(() => {}); await page.waitForTimeout(700); if (await page.locator(".note.err").count()) throw new Error("UI error: " + (await page.locator(".note.err").innerText())); };
const hashes = []; const grab = async (k) => { const h = await page.locator(".note a").first().getAttribute("href").catch(() => null); if (h) hashes.push([k, h]); };
const click = async (n, k) => { await page.getByRole("button", { name: n }).click(); await waitIdle(); if (k) await grab(k); };
const role = async (r) => { // hidden path: ?cuenta=artista|coleccionista (no visible role switch)
  const src = String(r instanceof RegExp ? r.source : r);
  const asArtist = !/Coleccionista|Collector/.test(src);
  const u = new URL(page.url());
  u.searchParams.set("cuenta", asArtist ? "artista" : "coleccionista");
  await page.goto(u.toString());
  await page.waitForTimeout(800);
};
const art = await browser.newPage({ viewport: { width: 500, height: 500 } });
await art.setContent(`<body style="margin:0;background:#FAF4E6"><svg width="500" height="500"><circle cx="250" cy="230" r="150" fill="none" stroke="#2B2B2B" stroke-width="6" stroke-dasharray="14 8"/><path d="M120 400 Q250 300 380 400" stroke="#2B2B2B" stroke-width="5" fill="none"/></svg></body>`);
await art.screenshot({ path: "/tmp/boceto.png" }); await art.close();

await page.goto(BASE + "/@kathonejo?demo=1"); await page.waitForTimeout(1200);
await page.locator(".cp-login").click();
const _u = new URL(page.url()); _u.searchParams.set("invitado", "1"); await page.goto(_u.toString());
await page.waitForSelector(".note.busy, .pm-avatar", { timeout: 15000 }); await waitIdle(); await grab("faucet");
{ // cheapest type the artist currently publishes, after a faucet top-up so the guest can afford it
  const { Keypair } = await import("@stellar/stellar-sdk");
  const address = Keypair.fromSecret(await page.evaluate(() => JSON.parse(localStorage.getItem("cename.demo") || "{}").collector)).publicKey();
  await page.evaluate(async (a) => fetch("/api/faucet", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address: a }) }), address);
  const prices = await page.locator(".type").evaluateAll((ts) => ts.map((e) => Number((e.innerText.match(/US\$ ([\d.,]+)/) || [])[1]?.replace(".", "").replace(",", ".") || 1e9)));
  await page.locator(".type").nth(prices.indexOf(Math.min(...prices))).click();
}
await page.locator(".typed textarea").fill("Un conejito con una lunita, para probar la prórroga.");
if (!(await page.locator(".terms-ok a[href='/terminos']").count())) throw new Error("no terms link on the letter");
await deck("carta-terminos", ".terms-ok");
await click(/Firmar y guardar/, "create");
await page.waitForURL(/#\/encargo\/\d+/);
const created = Date.now();
await role("Katho");
await click(/Aceptar el presupuesto/, "accept (25%)");
await page.locator(".jform, button:has-text('Firmá para escribir en la bitácora')").first().waitFor({ timeout: 30000 });
if (await page.getByRole("button", { name: "Firmá para escribir en la bitácora" }).count()) await click("Firmá para escribir en la bitácora");
await page.getByLabel("Qué querés contar").fill("Hoy elegí la paleta: rosa, amarillo y un cielo muy claro.");
await click("Guardar en la bitácora");
await page.getByRole("radio", { name: "Boceto" }).click();
await page.locator(".jform input[type=file]").setInputFiles("/tmp/boceto.png"); await waitIdle();
await page.getByLabel("Qué querés contar").fill("Primer boceto a lápiz.");
await click("Guardar en la bitácora");
await page.getByRole("radio", { name: "Avance" }).click();
await page.getByLabel("Qué querés contar").fill("Terminé el fondo.");
await click("Guardar en la bitácora");
await page.locator("summary", { hasText: "Pedir una prórroga oficial" }).click();
await page.getByLabel("Días extra").fill("1");
await page.getByLabel("Motivo").fill("La tinta necesita un día más de secado.");
await click("Pedir la prórroga", "request_extension");
await role("Coleccionista");
await page.waitForSelector("text=El artista pidió extender el plazo");
await deck("prorroga-pedida", ".ext");
await click("Aceptar la prórroga", "accept_extension");
const plazo = await page.locator(".typed-list div", { hasText: "plazo" }).innerText();
if (!/1 día|23 h/.test(plazo)) throw new Error("deadline not extended: " + plazo);
await shot("ticket-prorroga-aceptada"); await deck("bitacora", ".journal");
// wait until the ORIGINAL 2-minute deadline has passed: the refund must not be offered
await page.waitForTimeout(Math.max(0, created + 140000 - Date.now()));
await page.reload(); await page.waitForTimeout(3000);
if (await page.getByRole("button", { name: "Recuperar mi dinero" }).count()) throw new Error("refund offered despite the extension");
const t2 = await page.locator(".typed-list div", { hasText: "plazo" }).innerText();
await shot("despues-del-plazo-original");
const entries = await page.locator(".jlist li").count();
console.log(JSON.stringify({ W, url: page.url(), plazo, plazoAfter: t2, journalEntries: entries, hashes, errs }, null, 1));
await browser.close();
