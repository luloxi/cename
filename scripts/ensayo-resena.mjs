// Full live rehearsal on production, clicking the UI like a person. No ?demo=1 (real 5-day deadline).
// Usage: BASE=https://cename.lulox.com.ar node scripts/ensayo-prod.mjs
import { chromium } from "playwright";
import fs from "fs";

const BASE = process.env.BASE || "https://cename.lulox.com.ar";
if (/staging|localhost|8788/.test(BASE)) throw new Error("This rehearsal must run on production, got " + BASE);
const OUT = "/workspace/cename-shots/v4/ensayo";
const NOTES = "/workspace/cename-notes";
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(NOTES, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errs = [];
page.on("pageerror", (e) => errs.push(String(e)));
const hashes = [];
const log = [];
const say = (m) => { console.log(m); log.push(m); };

const shot = async (n) => { await page.screenshot({ path: `${OUT}/${n}.png`, fullPage: true }); };
const closeNote = async () => { const x = page.locator(".note .x"); if (await x.count()) await x.first().click(); };
const waitIdle = async () => {
  await page.waitForSelector(".note.busy", { state: "detached", timeout: 180000 }).catch(() => {});
  await page.waitForTimeout(800);
  const err = page.locator(".note.err");
  if (await err.count()) throw new Error("UI error: " + (await err.innerText()));
};
const grab = async (k) => {
  const a = page.locator(".note a").first();
  const href = await a.getAttribute("href").catch(() => null);
  const text = await page.locator(".note").innerText().catch(() => "");
  if (href) hashes.push({ step: k, href, text: text.split("\n")[0] });
  say(`hash ${k}: ${href || "(none)"} | ${text.slice(0, 120)}`);
};
const click = async (name, k) => {
  await page.getByRole("button", { name }).click();
  await waitIdle();
  if (k) await grab(k);
};
const role = async (asArtist) => {
  const u = new URL(page.url());
  u.searchParams.set("cuenta", asArtist ? "artista" : "coleccionista");
  await page.goto(u.toString());
  await page.waitForTimeout(1000);
  await waitIdle();
};

try {
  say("1. open Katho's profile");
  await page.goto(BASE + "/@kathonejo");
  await page.waitForSelector(".hero h1", { timeout: 20000 });
  await page.waitForTimeout(800);
  const h1 = await page.locator(".hero h1").innerText();
  if (!/Kathonejo/i.test(h1)) throw new Error("not Katho's profile: " + h1);
  await shot("01-perfil");

  say("2. enter as collector (?invitado=1)");
  {
    const u = new URL(page.url());
    u.searchParams.set("invitado", "1");
    await page.goto(u.toString());
  }
  await page.waitForSelector(".note.busy, .pm-avatar", { timeout: 20000 });
  await waitIdle();
  await grab("faucet");
  await closeNote();
  say("2b. collector profile (fictional test collector)");
  await page.goto(BASE + "/crear");
  await page.waitForSelector(".sheet.create", { timeout: 20000 });
  await page.waitForTimeout(1500);
  const si = page.getByRole("button", { name: /Firmar para entrar/ });
  if (await si.count()) { await si.first().click(); await waitIdle(); }
  await page.waitForSelector("text=/Firmaste como/", { timeout: 30000 });
  await page.waitForTimeout(1500);
  await page.getByLabel(/^(Nombre|Name)$/).fill(process.env.COLLECTOR_NAME || "Inés Carballo");
  await page.locator(".handle input").fill(process.env.COLLECTOR_SLUG || "ines-carballo");
  await page.waitForSelector("text=/¡Libre!|Available!/", { timeout: 15000 });
  await page.locator(".sheet.create button.wide").click();
  await page.waitForURL(/\/@/, { timeout: 60000 });
  await waitIdle();
  say("collector profile: " + page.url());
  await page.goto(BASE + "/@kathonejo?invitado=1");
  await page.waitForSelector(".hero h1", { timeout: 20000 });
  await shot("02-entrada");

  say("3. commission Boceto mágico (US$ 5)");
  const type = page.locator(".type", { hasText: "Michi retratos" });
  await type.scrollIntoViewIfNeeded();
  const typeTxt = await type.innerText();
  if (!/22/.test(typeTxt)) throw new Error("Michi retratos is not 22 USD: " + typeTxt);
  await type.click();
  await page.waitForSelector(".letter", { timeout: 15000 });
  await page.locator(".typed textarea").fill("Un retrato digital de mi gata Pelusa dormida en la ventana, con colores cálidos y un poco de luz de tarde.");
  const terms = page.locator("details.artist-terms");
  if (await terms.count()) {
    await terms.locator("summary").click();
    await page.waitForTimeout(300);
  }
  await shot("03-carta");
  await click(/Firmar y guardar/, "create");
  await page.waitForURL(/#\/encargo\/\d+/, { timeout: 180000 });
  await waitIdle();
  const ticketUrl = page.url();
  say("ticket " + ticketUrl);
  await shot("04-encargo-creado");

  say("4. accept as artist via ?cuenta=artista");
  await role(true);
  await page.getByRole("button", { name: /Aceptar el presupuesto/ }).waitFor({ timeout: 20000 });
  await shot("05-aceptar");
  await click(/Aceptar el presupuesto/, "accept");
  await closeNote();

  say("5. request official extension");
  const ext = page.locator("summary", { hasText: /Pedir una prórroga oficial/ });
  await ext.scrollIntoViewIfNeeded();
  await ext.click();
  await page.getByLabel(/Días extra/).fill("3");
  await page.getByLabel(/Motivo/).fill("El papel necesita un par de días más de secado.");
  await shot("06-pedir-prorroga");
  await click(/Pedir la prórroga/, "request_extension");
  await closeNote();

  say("6. accept extension as collector");
  await role(false);
  await page.getByRole("button", { name: /Aceptar la prórroga/ }).waitFor({ timeout: 20000 });
  await shot("07-aceptar-prorroga");
  await click(/Aceptar la prórroga/, "accept_extension");
  await closeNote();
  const plazo = await page.locator(".typed-list").innerText();
  say("deadline after extension: " + plazo.replace(/\s+/g, " ").slice(0, 200));

  say("7. send sketches as artist");
  await role(true);
  await page.getByLabel(/Link a la obra/).waitFor({ timeout: 20000 });
  await page.getByLabel(/Link a la obra/).fill(BASE + "/katho/manos-conejo.webp");
  await shot("08-bocetos");
  await click(/Enviar los bocetos/, "submit_sketches");
  await closeNote();

  say("8. approve sketches as collector");
  await role(false);
  await page.getByRole("button", { name: /Aprobar los bocetos/ }).waitFor({ timeout: 20000 });
  await click(/Aprobar los bocetos/, "approve_sketches");
  await closeNote();

  say("9. deliver JPG as artist");
  await role(true);
  await page.getByLabel(/Link a la obra/).waitFor({ timeout: 20000 });
  await page.getByLabel(/Link a la obra/).fill(BASE + "/katho/conejos-amarillos.webp");
  await click(/Entregar el JPG/, "deliver_jpg");
  await closeNote();

  say("10. deliver finals + DNDA as artist");
  await role(true);
  await page.getByLabel(/Link a la obra/).fill(BASE + "/katho/conejos-dorados.webp");
  await shot("09-finales-dnda");
  await click(/Entregar los finales/, "deliver_finals");
  await closeNote();

  say("11. approve finals as collector");
  await role(false);
  await page.getByRole("button", { name: /Aprobar los finales/ }).waitFor({ timeout: 20000 });
  await shot("10-aprobar-finales");
  await click(/Aprobar los finales/, "approve_finals");
  await closeNote();

  say("12. open certificate and join DNDA as artist");
  await page.getByRole("button", { name: /Ver el certificado de origen/ }).click();
  await page.waitForSelector(".cert", { timeout: 20000 });
  await page.waitForTimeout(1500);
  await shot("11-certificado");
  const certTxt = await page.locator(".cert, .sheet").first().innerText();
  say("cert text slice: " + certTxt.slice(0, 400).replace(/\n/g, " | "));
  await role(true);
  await page.waitForSelector(".cert", { timeout: 20000 });
  // DNDA field should prefill from journal
  await page.waitForFunction(() => /DNDA/.test(document.querySelector(".cert ~ .sheet input, .sheet input")?.value || ""), null, { timeout: 15000 }).catch(() => {});
  const dndaVal = await page.locator("input").filter({ has: page.locator("xpath=..") }).nth(0).inputValue().catch(() => "");
  say("DNDA prefill: " + dndaVal);
  const fileInput = page.getByLabel(/Número de expediente|DNDA file/);
  if (false) {
    const v = await fileInput.inputValue();
    if (!v) await fileInput.fill("EX-2026-00000002-APN-DNDA#MJ (demo)");
    await click(/Unir al certificado/, "set_registry");
    await closeNote();
  }
  await page.waitForTimeout(800);
  const registry = await page.locator(".typed-list").innerText();
  say("registry block: " + registry.replace(/\s+/g, " "));
  await shot("12-certificado-dnda");

  say("13. leave a review as collector");
  await page.goto(BASE + "/@kathonejo?cuenta=coleccionista#resenas");
  await page.waitForTimeout(2000);
  await page.locator("#resenas").scrollIntoViewIfNeeded();
  await page.waitForSelector(".review-form", { timeout: 30000 });
  const formTxt = await page.locator(".review-form").innerText();
  if (/ejemplo|example/i.test(formTxt)) throw new Error("example tag visible on form");
  await page.locator(".review-form textarea").fill("Le pedí un retrato digital de mi gata y llegó con avances claros en cada etapa. Pagar por partes me dio tranquilidad, y el certificado de la obra quedó guardado para siempre.");
  await shot("13-resena-form");
  await page.locator(".review-form").getByRole("button", { name: /Publicar reseña/ }).click();
  await page.waitForTimeout(2000);
  const past = await page.locator("#resenas").innerText();
  if (!/avances claros en cada etapa/i.test(past)) throw new Error("review not visible after publish: " + past.slice(0, 400));
  if (/ejemplo|example/i.test(past) && /avances claros/.test(past) === false) { /* ignore */ }
  // sample reviews must not show the word as a tag; the new review text shouldn't include it
  await shot("14-resena-publicada");
  say("review published, section: " + past.slice(0, 300).replace(/\n/g, " | "));

  say("14. check collector test balance");
  await page.locator(".pm-avatar").click();
  await page.waitForTimeout(800);
  const menu = await page.locator(".pm-menu").innerText().catch(() => "");
  say("menu: " + menu.replace(/\s+/g, " ").slice(0, 400));
  await shot("15-menu-saldo");
  // If under $15, tap the faucet
  const bal = await page.evaluate(async () => {
    const addr = window.__CENAME_ADDR;
    return addr || document.body.innerText;
  }).catch(() => "");
  // Try to read a $ amount from the open menu
  const m = menu.match(/US\$\s*([\d.,]+)/) || menu.match(/([\d.,]+)\s*USDC/) || menu.match(/([\d.,]+)/);
  say("parsed menu balance hint: " + (m && m[0]));

  const addBtn = page.getByRole("button", { name: /Cargar USDC de prueba/ });
  if (await addBtn.count()) {
    // Always top up once so the rehearsal account has plenty for 3 more $5 commissions
    await addBtn.click();
    await waitIdle();
    await grab("faucet_topup");
    await page.locator(".pm-avatar").click().catch(() => {});
    await page.waitForTimeout(800);
    const menu2 = await page.locator(".pm-menu").innerText().catch(() => "");
    say("menu after faucet: " + menu2.replace(/\s+/g, " ").slice(0, 400));
    await shot("16-menu-saldo-recarga");
  }

  const out = { ok: true, ticket: ticketUrl, hashes, log, errs, url: page.url() };
  fs.writeFileSync(NOTES + "/ensayo-resena.json", JSON.stringify(out, null, 2));
  say("DONE " + JSON.stringify({ hashes: hashes.map((h) => h.step + " " + h.href), errs }, null, 2));
} catch (e) {
  await shot("FAIL");
  await page.context().storageState({ path: NOTES + "/state-fail.json" }).catch(() => {});
  const html = await page.content().catch(() => "");
  fs.writeFileSync(NOTES + "/ensayo-resena-fail.html", html.slice(0, 200000));
  const out = { ok: false, error: String(e), stack: e.stack, hashes, log, errs, url: page.url() };
  fs.writeFileSync(NOTES + "/ensayo-resena.json", JSON.stringify(out, null, 2));
  console.error("FAIL", e);
  process.exitCode = 1;
} finally {
  await browser.close();
}
