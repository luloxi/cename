// Clean deck screenshots (no wallet, no toasts) in light/dark × es/en at 390 and 1280.
// Usage: BASE=… SLUG=… CID=… CERT=… node scripts/shots-v4.mjs
import { chromium } from "playwright";
const BASE = process.env.BASE, SLUG = process.env.SLUG, CID = process.env.CID || "1", CERT = process.env.CERT || "1";
const OUT = process.env.OUT || "/workspace/cename-shots/v4/deck";
const pages = [["landing", "/"], ["katho", "/@kathonejo"], ["configuracion", "/configuracion"], ["perfil", `/@${SLUG}`], ["crear", "/crear"], ["carta", `/@${SLUG}#/encargar/boceto`], ["ticket", `/@${SLUG}#/encargo/${CID}`], ["certificado", `/@${SLUG}#/certificado/${CERT}`], ["terminos", "/terminos"], ["mis-encargos", "/mis-encargos"], ["manual-dnda", "/manual-dnda"], ["tokenizacion", "/tokenizacion"]];
const browser = await chromium.launch();
for (const W of [390, 1280]) for (const theme of ["light", "dark"]) for (const lang of ["es", "en"]) {
  const ctx = await browser.newContext({ viewport: { width: W, height: W < 600 ? 844 : 900 }, colorScheme: theme });
  await ctx.addInitScript(([th, l]) => { localStorage.setItem("cename.theme", th); localStorage.setItem("cename.lang", l); }, [theme, lang]);
  const page = await ctx.newPage();
  for (const [n, path] of pages) {
    await page.goto(BASE + path); await page.waitForTimeout(n === "ticket" || n === "certificado" ? 3500 : 1500);
    const sel = { carta: ".letter", ticket: ".milestones", certificado: ".cert" }[n];
    if (sel) await page.evaluate((q) => { const e = document.querySelector(q); if (e) scrollTo(0, e.getBoundingClientRect().top + scrollY - 12); }, sel);
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${OUT}/${W}-${theme}-${lang}-${n}.png` });
  }
  await ctx.close();
}
await browser.close(); console.log("ok");
