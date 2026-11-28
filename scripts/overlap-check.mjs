// Checks that no decorative shape (sun, band, star) sits on top of any text or button, on every page, 390/1280, light/dark.
import { chromium } from "playwright";
const BASE = process.env.BASE || "http://localhost:8787";
const OUT = "/workspace/cename-shots/v4";
const pages = [["landing", "/"], ["katho", "/@kathonejo"], ["carta", "/@kathonejo#/encargar/boceto"], ["mis-encargos", "/mis-encargos"], ["crear", "/crear"], ["configuracion", "/configuracion"], ["terminos", "/terminos"], ["manual-dnda", "/manual-dnda"], ["tokenizacion", "/tokenizacion"]];
const b = await chromium.launch();
const res = [];
for (const W of [390, 1280]) for (const theme of ["light", "dark"]) {
  const ctx = await b.newContext({ viewport: { width: W, height: W === 390 ? 844 : 800 }, colorScheme: theme });
  await ctx.addInitScript((t) => localStorage.setItem("cename.theme", t), theme);
  const page = await ctx.newPage();
  for (const [n, path] of pages) {
    await page.goto(BASE + path); await page.waitForTimeout(1400);
    const hits = await page.evaluate(() => {
      const out = [];
      // decorations have pointer-events:none, which hides them from elementFromPoint; turn it on just for the check
      const st = document.createElement("style"); st.textContent = ".sun,.band,.star{pointer-events:auto!important}"; document.head.append(st);
      const els = [...document.querySelectorAll("main h1,main h2,main h3,main p,main a,main button,main label,main li,main .label,header button,header a")];
      for (const el of els) {
        el.scrollIntoView({ block: "center" });
        const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
        for (const [fx, fy] of [[.1, .5], [.5, .5], [.9, .5]]) {
          const top = document.elementFromPoint(r.left + r.width * fx, r.top + r.height * fy);
          if (top && top.closest(".sun,.band,.star")) { out.push((el.textContent || "").trim().slice(0, 40)); break; }
        }
      }
      st.remove();
      return out;
    });
    await page.evaluate(() => window.scrollTo(0, 0));
    if (process.env.SHOTS && (n === "mis-encargos" || n === "landing")) await page.screenshot({ path: `${OUT}/zfix-${W}-${theme}-${n}.png` });
    res.push({ W, theme, n, covered: hits });
  }
  await ctx.close();
}
await b.close();
console.log(JSON.stringify(res.filter((r) => r.covered.length), null, 1));
console.log("pages checked:", res.length, "with covered text:", res.filter((r) => r.covered.length).length);
