// Landing (/) at 390 and 1280, light/dark, ES/EN + every internal link answers and renders.
import { chromium } from "playwright";
const BASE = process.env.BASE || "http://localhost:8788";
const OUT = process.env.OUT || "/workspace/cename-shots/v4";
const browser = await chromium.launch();
const res = { shots: [], links: {}, errs: [] };
for (const W of [390, 1280]) for (const theme of ["light", "dark"]) for (const lang of ["es", "en"]) {
  const ctx = await browser.newContext({ viewport: { width: W, height: W < 600 ? 844 : 900 }, colorScheme: theme });
  await ctx.addInitScript(([th, l]) => { localStorage.setItem("cename.lang", l); localStorage.setItem("cename.theme", th); }, [theme, lang]);
  const p = await ctx.newPage(); p.on("pageerror", (e) => res.errs.push(String(e)));
  await p.goto(BASE + "/"); await p.waitForSelector(".landing-hero"); await p.waitForTimeout(1500);
  const f = `${OUT}/deck-${W}-${theme}-${lang}-landing.png`, full = `${OUT}/landing-${W}-${theme}-${lang}-full.png`;
  await p.screenshot({ path: f }); await p.screenshot({ path: full, fullPage: true }); res.shots.push(f, full);
  if (W === 390 && theme === "light" && lang === "es") {
    res.overflow = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    res.noPointer = await p.evaluate(() => [...document.querySelectorAll("a,button:not(:disabled)")].filter((e) => getComputedStyle(e).cursor !== "pointer").map((e) => e.outerHTML.slice(0, 60)));
    const hrefs = [...new Set(await p.$$eval("a[href]", (as) => as.map((a) => a.getAttribute("href")).filter((h) => h.startsWith("/") || h.startsWith("#"))))];
    for (const h of [...hrefs, "/#/encargo/1", "/#/artista"]) {
      const q = await ctx.newPage();
      await q.goto(BASE + (h.startsWith("#") ? "/" + h : h)); await q.waitForTimeout(1800);
      res.links[h] = { url: q.url().replace(BASE, ""), ok: (await q.locator("main section, main .hero").count()) > 0 && !(await q.locator("text=/No encontramos ese perfil|couldn't find that profile/").count()) };
      await q.close();
    }
  }
  await ctx.close();
}
console.log(JSON.stringify(res, null, 1));
await browser.close();
