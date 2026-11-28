// Profile editor: field-level errors, kept drafts, upload messages. Test profile only (prueba*), password account made on the fly.
// Usage: BASE=https://cename-staging…workers.dev W=390 PHASE=before|after OUT=/workspace/cename-shots/v5/profile node scripts/e2e-profile.mjs
import { chromium } from "playwright";
const BASE = process.env.BASE, W = Number(process.env.W || 390), PHASE = process.env.PHASE || "after";
const OUT = process.env.OUT || "/workspace/cename-shots/v5/profile";
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: W, height: W < 600 ? 844 : 900 } });
await ctx.addInitScript(() => { if (!localStorage.getItem("cename.lang")) localStorage.setItem("cename.lang", "es"); });
const page = await ctx.newPage(); const errs = []; page.on("pageerror", (e) => errs.push(String(e)));
const id = Date.now().toString(36).slice(-6), slug = `prueba${id}`, PW = "clave-de-prueba-" + id;
const btn = (re) => page.getByRole("button", { name: re });
const shot = (n) => page.screenshot({ path: `${OUT}/${PHASE}-${W}-${n}.png` });
const check = (ok, msg) => { if (!ok) throw new Error("FAIL " + msg); console.log("ok  ", msg); };
const idle = async () => { await page.waitForSelector(".note.busy", { state: "detached", timeout: 60000 }).catch(() => {}); await page.waitForTimeout(500); };
const puts = []; page.on("request", (r) => { if (r.method() === "PUT" && /\/api\/profiles\//.test(r.url())) puts.push(r.url()); });

// account + profile
await page.goto(BASE + "/"); await page.waitForTimeout(1200);
await page.locator(".cp-login").click(); await page.waitForSelector(".modal");
await page.locator(".modal").getByRole("button", { name: /^(Registrate|Sign up)$/ }).click();
await page.locator(".modal").getByLabel(/^(Usuario|Username)$/).fill("prueba_prof_" + id);
await page.locator(".modal").getByLabel(/^(Contraseña|Password)$/).fill(PW);
await btn(/^(Crear cuenta|Create account)$/).click();
await page.waitForSelector(".modal", { state: "detached", timeout: 30000 }); await idle();
await page.goto(BASE + "/crear"); await page.waitForSelector("text=/paso 1 de 3|step 1 of 3/", { timeout: 30000 });
await page.getByLabel(/^(Nombre|Name)$/).fill("Prueba Perfil");
await page.locator(".handle input").fill(slug);
await page.waitForSelector("text=/¡Libre!|Available!/", { timeout: 15000 });
await btn(/Seguir|Next/).click(); await btn(/Seguir|Next/).click();
await page.getByLabel(/Valor \(US\$\)|Price \(\$\)/).first().fill("3");
await btn(/Publicar mi perfil|Publish my profile/).click();
await page.waitForURL(new RegExp(`/@${slug}`), { timeout: 30000 }); await page.waitForSelector(".hero h1");
const edit = async () => { await page.goto(`${BASE}/@${slug}#/artista`); await page.waitForSelector(".form"); await page.waitForTimeout(800); };
const price = () => page.getByLabel(/Valor \(US\$\)|Price \(\$\)/).first();
await edit();

if (PHASE === "before") {
  await price().fill("500"); await btn(/Guardar mi perfil/).click(); await page.waitForTimeout(1200);
  console.log("toast:", await page.locator(".note.err").first().innerText().catch(() => "(none)"));
  await shot("price-too-high");
  await page.evaluate(() => scrollTo(0, 0)); await shot("top");
  await browser.close(); process.exit(0);
}

const alertTxt = async () => (await page.locator("p.note.err[role=alert]").innerText().catch(() => ""));
// a) a price above the limit: said in words, nothing sent, field focused and marked
const before = puts.length;
await price().fill("500"); await btn(/Guardar mi perfil|Save my profile/).click(); await page.waitForTimeout(600);
let msg = await alertTxt(); console.log("msg:", msg.replace(/\n/g, " "));
check(/Valor|Price/.test(msg) && /No se guardó|Not saved/.test(msg), "limit message names the field");
check(puts.length === before, "client check stops the request");
check(await price().evaluate((e) => e === document.activeElement && e.getAttribute("aria-invalid") === "true"), "field focused and marked");
await shot("price-too-high");
// b) empty price
await price().fill(""); await btn(/Guardar mi perfil|Save my profile/).click(); await page.waitForTimeout(500);
check(/Valor|Price/.test(await alertTxt()), "empty price message");
// c) typing clears the message; a valid price saves
await price().fill("150"); check((await alertTxt()) === "", "message clears when she edits");
await btn(/Guardar mi perfil|Save my profile/).click(); await idle();
check(/Todo guardado|All saved/.test(await page.locator(".save-state").innerText()), "saved state shown");
let prof = await page.evaluate(async (s) => (await fetch(`/api/profiles/${s}`)).json(), slug);
check(prof.types[0].priceUsdc === 150, "150 saved (old cap was 50)");
await shot("saved");
// d) draft survives a failed save and a reload
await page.getByLabel(/Qué hacés|What you do/).fill("Borrador sin guardar");
await price().fill("900"); await btn(/Guardar mi perfil|Save my profile/).click(); await page.waitForTimeout(500);
check(await page.getByLabel(/Qué hacés|What you do/).inputValue() === "Borrador sin guardar", "typed text kept after failed save");
check(/sin guardar|unsaved/.test(await page.locator(".save-state").innerText()), "unsaved state shown");
await page.reload(); await page.waitForSelector(".form"); await page.waitForTimeout(1200);
check(await page.getByLabel(/Qué hacés|What you do/).inputValue() === "Borrador sin guardar", "draft restored after reload");
check(await page.locator(".note", { hasText: /Recuperamos|recovered/ }).count() === 1, "restore notice");
await shot("draft-restored");
await page.locator(".note .link", { hasText: /Descartarlo|Discard it/ }).click(); await page.waitForTimeout(300);
check(await page.getByLabel(/Qué hacés|What you do/).inputValue() !== "Borrador sin guardar", "discard restores the saved profile");
// e) offline / server down: the message says so and nothing is lost
await page.getByLabel(/Qué hacés|What you do/).fill("Sin conexión");
await page.route("**/api/profiles/*", (r) => (r.request().method() === "PUT" ? r.abort() : r.continue()));
await btn(/Guardar mi perfil|Save my profile/).click(); await page.waitForTimeout(600);
check(/conexión|reach the server/.test(await alertTxt()), "network error says so");
check(await page.getByLabel(/Qué hacés|What you do/).inputValue() === "Sin conexión", "typed text kept after network error");
await page.unroute("**/api/profiles/*");
await btn(/Guardar mi perfil|Save my profile/).click(); await idle();
prof = await page.evaluate(async (s) => (await fetch(`/api/profiles/${s}`)).json(), slug);
check(prof.tagline === "Sin conexión", "retry saved it");
// f) server answers with the field (a client that skips the check)
const r = await page.evaluate(async (s) => { const p = await (await fetch(`/api/profiles/${s}`)).json(); p.works = [{ src: "/media/x.webp", title: "x".repeat(81) }]; const x = await fetch(`/api/profiles/${s}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(p) }); return [x.status, await x.json()]; }, slug);
check(r[0] === 400 && r[1].field === "works.0.title" && r[1].rule === "max" && r[1].limit === 80, "server names field " + JSON.stringify(r[1]));
// g) uploads: wrong file says why, with the limit
await page.locator("input[type=file]").first().setInputFiles({ name: "nota.txt", mimeType: "text/plain", buffer: Buffer.from("hola") }); await page.waitForTimeout(800);
const up = await page.locator(".upload-note.bad").first().innerText().catch(() => "");
check(/nota\.txt/.test(up) && /JPG|PNG/.test(up), "bad file message: " + up);
await page.locator(".upload-note.bad").first().scrollIntoViewIfNeeded(); await page.waitForTimeout(300); await shot("upload-error");
await page.evaluate(() => scrollTo(0, 0)); await shot("top");
check(errs.length === 0, "no page errors " + errs.join("|"));
await browser.close();
