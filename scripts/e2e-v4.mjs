// v4 end-to-end on testnet: a NEW artist creates a profile with a test wallet (local signer, signed login),
// receives a commission from the test collector, accepts, delivers and gets paid when the collector approves.
// Usage: BASE=https://cename-staging…workers.dev W=390 THEME=light|dark LANG_=es|en node scripts/e2e-v4.mjs
import { chromium } from "playwright";
import fs from "fs";
const BASE = process.env.BASE || "http://localhost:8788";
const W = Number(process.env.W || 390);
const THEME = process.env.THEME || "light", LANG = process.env.LANG_ || "es";
const OUT = process.env.OUT || "/workspace/cename-shots/v4";
const tag = `${W}-${THEME}-${LANG}`;
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: W, height: W < 600 ? 844 : 900 }, colorScheme: THEME });
await ctx.addInitScript(([th, l]) => { if (!localStorage.getItem("cename.lang")) { localStorage.setItem("cename.lang", l); localStorage.setItem("cename.theme", th); } }, [THEME, LANG]);
const page = await ctx.newPage();
const errs = []; page.on("pageerror", (e) => errs.push(String(e)));

// test artwork made on the fly (pastel shapes), so the upload path to R2 is exercised
const art = async (file, bg, fg) => {
  const p = await browser.newPage({ viewport: { width: 600, height: 600 } });
  await p.setContent(`<body style="margin:0;background:${bg}"><div style="position:absolute;left:120px;top:110px;width:360px;height:360px;border-radius:50%;background:${fg}"></div><div style="position:absolute;left:0;right:0;top:400px;height:70px;background:#2B2B2B;transform:rotate(-8deg)"></div></body>`);
  await p.screenshot({ path: file }); await p.close(); return file;
};
const imgs = [await art("/tmp/v4-a.png", "#FAF4E6", "#F7C6D9"), await art("/tmp/v4-b.png", "#9ED8F5", "#FFE66D"), await art("/tmp/v4-c.png", "#FFE66D", "#9ED8F5")];

const shot = (n) => page.screenshot({ path: `${OUT}/e2e-${tag}-${n}.png`, fullPage: true });
const closeNote = async () => { const x = page.locator(".note .x"); if (await x.count()) await x.first().click(); };
const deck = async (n, sel) => { await closeNote(); if (sel) await page.evaluate((q) => { const e = document.querySelector(q); if (e) scrollTo(0, e.getBoundingClientRect().top + scrollY - 12); }, sel); else await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(400); await page.screenshot({ path: `${OUT}/deck-${tag}-${n}.png` }); };
const waitIdle = async () => {
  await page.waitForSelector(".note.busy", { state: "detached", timeout: 180000 }).catch(() => {});
  await page.waitForTimeout(700);
  if (await page.locator(".note.err").count()) throw new Error("UI error: " + (await page.locator(".note.err").innerText()));
};
const hashes = [];
const grab = async () => { const h = await page.locator(".note a").first().getAttribute("href").catch(() => null); if (h) hashes.push(h); };
const btn = (re) => page.getByRole("button", { name: re });
const role = async (r) => { // hidden path: ?cuenta=artista|coleccionista (no visible role switch)
  const src = String(r instanceof RegExp ? r.source : r);
  const asArtist = !/Coleccionista|Collector/.test(src);
  const u = new URL(page.url());
  u.searchParams.set("cuenta", asArtist ? "artista" : "coleccionista");
  await page.goto(u.toString());
  await page.waitForTimeout(800);
};

// 1) create the profile
await page.goto(BASE + "/crear"); await page.waitForTimeout(1200);
await deck("crear-0");
await btn(/Usar una cuenta de prueba|Use a test account/).click();
await page.waitForSelector(".note.busy", { timeout: 5000 }); await waitIdle(); await grab();
await btn(/Firmar para entrar|Sign to enter/).click(); await waitIdle();
await page.waitForSelector("text=/paso 1 de 3|step 1 of 3/", { timeout: 20000 });
const slug = `prueba${Date.now().toString(36).slice(-5)}`;
await page.getByLabel(/^(Nombre|Name)$/).fill(LANG === "en" ? "Lu Test Painter" : "Lu Pintora de Prueba");
await page.locator(".handle input").fill(slug);
await page.waitForSelector("text=/¡Libre!|Available!/", { timeout: 15000 });
await page.getByLabel(/Qué hacés|What you do/).fill(LANG === "en" ? "Pastel paintings and ink" : "Pinturas pastel y tinta");
await page.getByLabel(/Dónde estás|Where you are/).fill("Rosario, Santa Fe");
await page.locator("input[type=file]").first().setInputFiles(imgs[0]); await waitIdle();
await page.waitForSelector(".photo-row img", { timeout: 20000 });
await deck("crear-1", ".create");
await btn(/Seguir|Next/).click();
const row = page.locator(".link-row").first();
await row.locator("input").nth(0).fill("Instagram"); await row.locator("input").nth(1).fill("instagram.com/cename_test"); await row.locator("input").nth(2).fill("@cename_test");
await page.locator("input[type=file]").first().setInputFiles([imgs[1], imgs[2]]); await waitIdle();
await page.waitForFunction(() => document.querySelectorAll(".thumb img").length >= 2, null, { timeout: 30000 });
await page.locator(".thumb input").nth(0).fill(LANG === "en" ? "Yellow moon" : "Luna amarilla");
await page.locator(".thumb input").nth(1).fill(LANG === "en" ? "Pink sun" : "Sol rosa");
await deck("crear-2", ".create");
await btn(/Seguir|Next/).click();
await page.getByLabel(/Valor \(US\$\)|Price \(\$\)/).first().fill("4");
await deck("crear-3", ".create");
await btn(/Publicar mi perfil|Publish my profile/).click();
await page.waitForURL(new RegExp(`/@${slug}`), { timeout: 30000 }); await page.waitForSelector(".hero h1"); await page.waitForTimeout(1200);
await shot("01-perfil"); await deck("perfil");
const prof = await page.evaluate(async (s) => (await fetch(`/api/profiles/${s}`)).json(), slug);
const artistAddr = prof.address, W1 = BASE + prof.works[0].src, W2 = BASE + prof.works[1].src, AV = BASE + prof.avatar;

// 2) the collector commissions the new artist
await role(/Coleccionista|Collector/);
await page.locator(".type").first().click();
await page.locator(".typed textarea").fill(LANG === "en" ? "A tiny moon for my studio, in pastel pink." : "Una lunita para mi taller, en rosa pastel.");
await deck("carta", ".letter");
await btn(/Firmar y guardar|Sign and hold/).click();
await page.waitForURL(/#\/encargo\/\d+/, { timeout: 180000 }); await waitIdle(); await grab();
const cid = Number(page.url().match(/encargo\/(\d+)/)[1]);
const link = (u) => page.getByLabel(/Link a la obra|Link to the piece/).fill(u);
await role(/^(Artista|Artist)$/);
await btn(/Aceptar el presupuesto|Accept the budget/).click(); await waitIdle(); await grab();          // hito 1: 25%
await link(AV); await btn(/Enviar los bocetos|Send the sketches/).click(); await waitIdle(); await grab();
await role(/Coleccionista|Collector/);
await btn(/Aprobar los bocetos|Approve the sketches/).click(); await waitIdle(); await grab();          // hito 2: 50%
await role(/^(Artista|Artist)$/);
await link(W1); await btn(/Entregar el JPG|Deliver the JPG/).click(); await waitIdle(); await grab(); // hito 3: 75%
await deck("ticket-hitos", ".milestones");
await link(W2); await btn(/Entregar los finales|Deliver the finals/).click(); await waitIdle(); await grab();
await role(/Coleccionista|Collector/);
await deck("ticket", ".ticket-sheet");
await btn(/Aprobar los finales|Approve the finals/).click(); await waitIdle(); await grab();             // hito 4: 100% + cert
await page.evaluate(() => document.querySelector(".milestones")?.scrollIntoView()); await deck("ticket-completo", ".milestones");
await shot("02-aprobado");
await btn(/Ver el certificado|See the certificate/).click(); await page.waitForSelector(".cert"); await page.waitForTimeout(800);
await deck("certificado", ".cert");
const certUrl = page.url();
// artist got paid: read balance of the artist from Horizon
const bal = await page.evaluate(async (a) => { const r = await (await fetch(`https://horizon-testnet.stellar.org/accounts/${a}`)).json(); return r.balances.find((b) => b.asset_code === "USDC")?.balance; }, artistAddr);
await page.goto(`${BASE}/@${slug}`); await page.waitForTimeout(1500); await shot("03-perfil-con-encargos");
// collector network: follow the artist as the collector, then "Mis encargos" shows the commission and the artist
await role(/Coleccionista|Collector/);
await page.locator(".hero .follow").click(); await waitIdle();
await page.waitForSelector(".hero .follow.on", { timeout: 15000 });
await page.goto(`${BASE}/mis-encargos`); await page.waitForSelector(".envelopes li", { timeout: 60000 }); await page.waitForTimeout(1500);
const mineTxt = await page.locator("main").innerText();
if (!mineTxt.includes(LANG === "en" ? "Lu Test Painter" : "Lu Pintora de Prueba")) throw new Error("followed artist missing in Mis encargos");
if (!(await page.locator(`.envelopes a[href*="#/encargo/${cid}"]`).count())) throw new Error("commission missing in Mis encargos");
await shot("04-mis-encargos"); await deck("mis-encargos");
await page.goto(`${BASE}/@${slug}`); await page.waitForTimeout(1200);
// header: avatar menu (signed in as the artist)
await page.locator(".pm-avatar").click(); await page.waitForSelector(".pm-menu"); await deck("menu");
const bad = await page.evaluate(() => [...document.querySelectorAll("button:not(:disabled),a,summary,[role=tab],.work,.type,label.file")].filter((e) => getComputedStyle(e).cursor !== "pointer").map((e) => e.outerHTML.slice(0, 80)));
const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
fs.writeFileSync(`${OUT}/run-${tag}.json`, JSON.stringify({ slug, artistAddr, cid, certUrl, artistUsdc: bal, hashes }, null, 1));
console.log(JSON.stringify({ tag, profile: `${BASE}/@${slug}`, artistAddr, cid, certUrl, artistUsdc: bal, hashes, errs, noPointer: bad, overflow }, null, 1));
await browser.close();
