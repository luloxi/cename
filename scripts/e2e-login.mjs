// v4.2: login modal + embedded wallets (username/password; Google uses the same path after the ID token).
// An artist signs up with username+password (wallet created by the Worker), creates and edits a profile (embedded signature),
// a second password user commissions her, the alert is recorded for push, and she accepts the budget (embedded tx signature).
// Usage: BASE=https://cename-staging…workers.dev W=390 THEME=light|dark LANG_=es|en node scripts/e2e-login.mjs
import { chromium } from "playwright";
import fs from "fs";
const BASE = process.env.BASE || "http://localhost:8788";
const W = Number(process.env.W || 390);
const THEME = process.env.THEME || "light", LANG = process.env.LANG_ || "es";
const OUT = process.env.OUT || "/workspace/cename-shots/v4";
const tag = `${W}-${THEME}-${LANG}`;
const browser = await chromium.launch();
const mk = async () => {
  const ctx = await browser.newContext({ viewport: { width: W, height: W < 600 ? 844 : 900 }, colorScheme: THEME });
  await ctx.addInitScript(([th, l]) => { if (!localStorage.getItem("cename.lang")) { localStorage.setItem("cename.lang", l); localStorage.setItem("cename.theme", th); } }, [THEME, LANG]);
  const page = await ctx.newPage(); page.errs = []; page.on("pageerror", (e) => page.errs.push(String(e))); return page;
};
const page = await mk();
const closeNote = async (p = page) => { const x = p.locator("body > #root .note .x"); if (await x.count()) await x.first().click().catch(() => {}); };
const deck = async (n, sel, p = page) => { await closeNote(p); if (sel) await p.evaluate((q) => { const e = document.querySelector(q); if (e) scrollTo(0, e.getBoundingClientRect().top + scrollY - 12); }, sel); else await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(400); await p.screenshot({ path: `${OUT}/deck-${tag}-${n}.png` }); };
const waitIdle = async (p = page) => {
  await p.waitForSelector(".note.busy", { state: "detached", timeout: 180000 }).catch(() => {});
  await p.waitForTimeout(700);
  if (await p.locator(".note.err").count()) throw new Error("UI error: " + (await p.locator(".note.err").first().innerText()));
};
const hashes = [];
const grab = async (p = page) => { const h = await p.locator(".note a").first().getAttribute("href").catch(() => null); if (h) hashes.push(h); };
const btn = (re, p = page) => p.getByRole("button", { name: re });
const tab = (re, p = page) => p.getByRole("tab", { name: re });
const art = async (file) => { const p = await browser.newPage({ viewport: { width: 500, height: 500 } }); await p.setContent(`<body style="margin:0;background:#9ED8F5"><div style="position:absolute;left:100px;top:100px;width:300px;height:300px;border-radius:50%;background:#F7C6D9"></div></body>`); await p.screenshot({ path: file }); await p.close(); return file; };
const av = await art("/tmp/v42-av.png");
const id = Date.now().toString(36).slice(-6);
const PW = "clave-de-prueba-" + id;
const signup = async (p, user) => {
  await p.locator(".cp-login").click(); await p.waitForSelector(".modal");
  await p.locator(".modal").getByRole("button", { name: /^(Registrate|Sign up)$/ }).click();
  await p.locator(".modal").getByLabel(/^(Usuario|Username)$/).fill(user);
  await p.locator(".modal").getByLabel(/^(Contraseña|Password)$/).fill(PW);
  await btn(/^(Crear cuenta|Create account)$/, p).click();
  await p.waitForSelector(".modal", { state: "detached", timeout: 30000 });
  await waitIdle(p);
  await p.waitForFunction(async () => { const m = await (await fetch("/api/me")).json(); if (!m.session?.address) return false; const r = await (await fetch(`https://horizon-testnet.stellar.org/accounts/${m.session.address}`)).json(); return (r.balances || []).some((b) => b.asset_code === "USDC" && +b.balance > 0); }, null, { timeout: 90000, polling: 2000 });
};

// 1) the modal (Google button rendered by GIS, password, wallet, test accounts)
await page.goto(BASE + "/@kathonejo"); await page.waitForTimeout(1500);
await page.locator(".cp-login").click(); await page.waitForSelector(".modal"); await page.waitForTimeout(2500);
await page.screenshot({ path: `${OUT}/deck-${tag}-login-modal.png` });
const gis = await page.locator(".modal .gbtn iframe, .modal .gbtn div[role=button]").count();
await page.locator(".modal").getByLabel(/^(Usuario|Username)$/).fill("nadie_" + id);
await page.locator(".modal").getByLabel(/^(Contraseña|Password)$/).fill("incorrecta123");
await page.locator(".modal form").getByRole("button", { name: /^(Entrar|Sign in)$/ }).click();
await page.waitForSelector(".modal .login-err", { timeout: 20000 });
const wrongMsg = await page.locator(".modal .login-err").innerText();
await page.screenshot({ path: `${OUT}/deck-${tag}-login-error.png` });
await page.locator(".modal").getByRole("button", { name: /^(Registrate|Sign up)$/ }).click(); await page.waitForTimeout(300);
await page.screenshot({ path: `${OUT}/deck-${tag}-login-signup.png` });
await page.locator(".modal").getByRole("button", { name: /^(Usar wallet|Use a wallet)$/ }).click(); await page.waitForTimeout(300);
await page.screenshot({ path: `${OUT}/deck-${tag}-login-wallet.png` });
const modalFits = await page.evaluate(() => { const m = document.querySelector(".modal").getBoundingClientRect(); return m.top >= 0 && m.bottom <= innerHeight; });
await page.locator(".modal > .x").click();

// 2) artist: sign up with username + password → wallet created and funded on its own
const artistUser = "prueba_art_" + id;
await signup(page, artistUser);
await page.locator(".pm-avatar").click(); await page.waitForTimeout(1500); await deck("menu-embedded"); await page.keyboard.press("Escape");
// 3) create the profile (signed by the embedded wallet on the server)
await page.goto(BASE + "/crear"); await page.waitForSelector("text=/paso 1 de 3|step 1 of 3/", { timeout: 30000 });
const slug = `prueba${id}`;
await page.getByLabel(/^(Nombre|Name)$/).fill("Prueba Contraseña");
await page.locator(".handle input").fill(slug);
await page.waitForSelector("text=/¡Libre!|Available!/", { timeout: 15000 });
await page.locator("input[type=file]").first().setInputFiles(av); await waitIdle();
await btn(/Seguir|Next/).click(); await btn(/Seguir|Next/).click();
await page.getByLabel(/Valor \(US\$\)|Price \(\$\)/).first().fill("3");
await btn(/Publicar mi perfil|Publish my profile/).click();
await page.waitForURL(new RegExp(`/@${slug}`), { timeout: 30000 }); await page.waitForSelector(".hero h1");
// 4) edit it
await page.goto(`${BASE}/@${slug}#/artista`); await page.waitForTimeout(1500);
await page.getByLabel(/Qué hacés|What you do/).fill("Editado con la wallet embebida");
await btn(/Guardar mi perfil|Save my profile/).click(); await waitIdle();
const prof = await page.evaluate(async (s) => (await fetch(`/api/profiles/${s}`)).json(), slug);
if (prof.tagline !== "Editado con la wallet embebida" || !prof.canEdit) throw new Error("embedded edit failed");
// 5) settings (crypto lives here) + alerts
await page.goto(`${BASE}/configuracion`); await page.waitForSelector(".settings"); await page.waitForTimeout(2000);
await page.locator(".notif .check input").check();
await page.locator(".notif").getByLabel(/Mail para avisos|Email for alerts/).fill("avisos@example.invalid"); // reserved TLD: never a real inbox
await page.locator(".notif").getByRole("button", { name: /Guardar avisos|Save alerts/ }).click(); await waitIdle();
await deck("configuracion"); await page.screenshot({ path: `${OUT}/e2e-${tag}-configuracion.png`, fullPage: true });

// 6) a collector (another password account) commissions her
const col = await mk();
await col.goto(`${BASE}/@${slug}`); await col.waitForTimeout(1200);
await signup(col, "prueba_col_" + id);
await col.locator(".type").first().click();
await col.locator(".typed textarea").fill("Un sol rosa para la cocina.");
await deck("carta-regalias", ".letter .ticket", col);
await btn(/Firmar y guardar|Sign and hold/, col).click();
await col.waitForURL(/#\/encargo\/\d+/, { timeout: 180000 }); await waitIdle(col); await grab(col);
const cid = Number(col.url().match(/encargo\/(\d+)/)[1]);
await col.waitForTimeout(3000);
const again = await col.evaluate(async (i) => (await fetch("/api/notify/commission", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: i }) })).json(), cid);
const latest = await page.evaluate(async () => (await fetch("/api/notify/latest")).json());
if (!again.already || latest.latest?.id !== cid) throw new Error("alert not recorded " + JSON.stringify({ again, latest }));
// 7) she accepts the budget: the Worker signs the transaction with her embedded wallet
await page.goto(`${BASE}/@${slug}#/encargo/${cid}`); await page.waitForTimeout(2500);
await btn(/Aceptar el presupuesto|Accept the budget/).click(); await waitIdle(); await grab();
await deck("ticket-embedded", ".milestones");
// 8) sign out and back in with the password
await page.locator(".pm-avatar").click(); await page.getByRole("menuitem", { name: /Salir|Sign out/ }).click(); await waitIdle();
await page.locator(".cp-login").click();
await page.locator(".modal").getByLabel(/^(Usuario|Username)$/).fill(artistUser);
await page.locator(".modal").getByLabel(/^(Contraseña|Password)$/).fill(PW);
await page.locator(".modal form").getByRole("button", { name: /^(Entrar|Sign in)$/ }).click();
await page.waitForSelector(".modal", { state: "detached", timeout: 30000 }); await waitIdle();
const me = await page.evaluate(async () => (await fetch("/api/me")).json());
if (me.profile?.slug !== slug || me.session?.kind !== "password") throw new Error("re-login failed");
// 9) the collector makes an (optional) collector profile: no commission section
await col.goto(BASE + "/crear"); await col.waitForSelector("text=/paso 1 de 3|step 1 of 3/", { timeout: 30000 });
await col.getByRole("radio", { name: /Soy coleccionista|I'm a collector/ }).click();
const cslug = `pruebacol${id}`;
await col.getByLabel(/^(Nombre|Name)$/).fill("Coleccionista de Prueba");
await col.locator(".handle input").fill(cslug);
await col.waitForSelector("text=/¡Libre!|Available!/", { timeout: 15000 });
await btn(/Seguir|Next/, col).click();
await btn(/Publicar mi perfil|Publish my profile/, col).click();
await col.waitForURL(new RegExp(`/@${cslug}`), { timeout: 30000 }); await col.waitForSelector(".hero h1"); await col.waitForTimeout(1200);
if (await col.locator("#encargar").count()) throw new Error("collector profile shows commissions");
await deck("perfil-coleccionista", null, col);
const bad = await page.evaluate(() => [...document.querySelectorAll("button:not(:disabled),a,[role=tab],.type")].filter((e) => getComputedStyle(e).cursor !== "pointer").map((e) => e.outerHTML.slice(0, 80)));
const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
const out = { tag, modalFits, profile: `${BASE}/@${slug}`, artistWallet: prof.address, cid, gisButton: gis, wrongMsg, hashes, errs: [...page.errs, ...col.errs], noPointer: bad, overflow };
fs.writeFileSync(`${OUT}/run-login-${tag}.json`, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
await browser.close();
