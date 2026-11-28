// Display names (no wallet as identity), highlighted test faucet, coming-soon ramps and shipping.
import { chromium } from "playwright";
const BASE = process.env.BASE || "http://localhost:8787";
const OUT = "/workspace/cename-shots/v4";
const b = await chromium.launch();
const report = {};
async function shot(p, name) { await p.screenshot({ path: `${OUT}/${name}.png`, fullPage: true }); }

// 390 light ES: sign up, letter signature is the username, shipping on physical, not on digital, settings ramps
{
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "light" });
  await ctx.addInitScript(() => localStorage.setItem("cename.theme", "light"));
  const p = await ctx.newPage();
  const cons = []; p.on("pageerror", (e) => cons.push(String(e)));
  await p.goto(BASE + "/@kathonejo"); await p.waitForTimeout(1200);
  await p.locator(".cp-login").click(); await p.waitForSelector(".modal");
  await p.getByRole("button", { name: "Registrate" }).click();
  const user = "nombres" + Math.random().toString(36).slice(2, 6);
  await p.locator(".modal").getByLabel(/^(Usuario|Username)$/).fill(user);
  await p.locator(".modal").getByLabel(/^(Contraseña|Password)$/).fill("prueba-segura-1");
  await p.locator(".modal form").getByRole("button", { name: /^(Crear cuenta|Create account)$/ }).click();
  await p.waitForSelector(".modal", { state: "detached", timeout: 60000 });
  await p.waitForSelector(".pm-avatar", { timeout: 30000 });
  await p.waitForFunction(async () => { const m = await (await fetch("/api/me")).json(); return !!(m.session && (m.session.username || m.session.name || m.session.email || m.profile?.name)); }, null, { timeout: 30000 });
  await p.waitForTimeout(400);
  // open avatar menu
  await p.locator(".pm-avatar").click(); await p.waitForTimeout(400);
  const menuText = await p.locator(".pm-menu").innerText();
  const who = (await p.locator(".pm-who").innerText()).trim();
  await p.screenshot({ path: `${OUT}/deck-390-light-es-menu-nombre.png` });
  const walletInMenu = /G[A-Z2-7]{3}…/.test(menuText) || who.startsWith("G");
  await p.keyboard.press("Escape");
  const faucetHi = await p.locator(".pm-item.faucet").count();
  const withdraw = await p.getByRole("menuitem", { name: /Retirar a tu banco/ }).count();
  // letter physical
  await p.goto(BASE + "/@kathonejo#/encargar/boceto"); await p.waitForTimeout(1500);
  const sign = await p.locator(".sign-name").innerText();
  const shipBtn = await p.getByRole("link", { name: "Coordinar con el artista" }).count();
  const soon = await p.locator(".ship-block .soon-item").count();
  const walletInLetter = /G[A-Z2-7]{8,}/.test(await p.locator(".letter").innerText());
  await p.screenshot({ path: `${OUT}/deck-390-light-es-carta-nombre.png`, fullPage: true });
  // digital: no shipping
  await p.goto(BASE + "/@kathonejo#/encargar/digital"); await p.waitForTimeout(1200);
  const shipDigital = await p.locator(".ship-block").count();
  // settings
  await p.goto(BASE + "/configuracion#dinero"); await p.waitForTimeout(1500);
  const setText = await p.locator(".settings").innerText();
  const faucetSet = await p.locator(".faucet-btn").count();
  const ramps = await p.locator(".ramps .soon-item").count();
  const walletOnlyInKv = (await p.locator(".settings .kv").innerText()).includes("G") && !/G[A-Z2-7]{8,}/.test(setText.replace(await p.locator(".settings .kv").innerText(), ""));
  await p.screenshot({ path: `${OUT}/deck-390-light-es-configuracion-dinero.png`, fullPage: true });
  // contact jump
  await p.goto(BASE + "/@kathonejo#contacto"); await p.waitForTimeout(800);
  const contact = await p.locator("#contacto").count();
  report.phone = { user, who, sign, signIsUser: sign === user, shipBtn, soon, walletInLetter, walletInMenu, faucetHi, withdraw, shipDigital, faucetSet, ramps, contact, walletOnlyInKv, cons };
  await ctx.close();
}
// 1280 dark EN
{
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: "dark" });
  await ctx.addInitScript(() => { localStorage.setItem("cename.theme", "dark"); localStorage.setItem("cename.lang", "en"); });
  const p = await ctx.newPage();
  await p.goto(BASE + "/@kathonejo"); await p.waitForTimeout(1200);
  await p.locator(".cp-login").click(); await p.waitForSelector(".modal");
  await p.locator(".modal").getByRole("button", { name: /^(Sign up|Registrate)$/ }).click();
  const user = "names" + Math.random().toString(36).slice(2, 6);
  await p.locator(".modal").getByLabel(/^(Usuario|Username)$/).fill(user);
  await p.locator(".modal").getByLabel(/^(Contraseña|Password)$/).fill("prueba-segura-1");
  await p.locator(".modal form").getByRole("button", { name: /^(Crear cuenta|Create account)$/ }).click();
  await p.waitForSelector(".modal", { state: "detached", timeout: 60000 });
  await p.waitForSelector(".pm-avatar", { timeout: 30000 });
  await p.waitForTimeout(800);
  await p.goto(BASE + "/@kathonejo#/encargar/lienzo"); await p.waitForTimeout(1500);
  const sign = await p.locator(".sign-name").innerText().catch(() => "");
  const ship = await p.getByRole("link", { name: /Arrange with the artist|Coordinar con el artista/ }).count();
  await p.screenshot({ path: `${OUT}/deck-1280-dark-en-carta-nombre.png`, fullPage: true });
  await p.goto(BASE + "/settings#dinero"); await p.waitForTimeout(1200);
  if (!(await p.locator(".ramps").count())) await p.goto(BASE + "/configuracion#dinero");
  await p.waitForTimeout(1200);
  const ramps = await p.locator(".ramps .soon-item").count();
  const faucet = await p.locator(".faucet-btn").count();
  await p.screenshot({ path: `${OUT}/deck-1280-dark-en-configuracion-dinero.png`, fullPage: true });
  // ticket on a physical type if we can open katho ticket? skip if none. Check letter already.
  report.desktop = { user, sign, signIsUser: sign === user, ship, ramps, faucet };
  await ctx.close();
}
await b.close();
console.log(JSON.stringify(report, null, 2));
