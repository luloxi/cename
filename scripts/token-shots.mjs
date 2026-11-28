import { chromium } from "playwright";
const BASE = process.env.BASE || "http://localhost:8787";
const OUT = process.env.OUT || "/workspace/cename-shots/v4";
const b = await chromium.launch();
async function shot(W, theme, lang, name, open = false) {
  const ctx = await b.newContext({ viewport: { width: W, height: W === 390 ? 844 : 900 }, colorScheme: theme });
  await ctx.addInitScript(([th, lg]) => { localStorage.setItem("cename.theme", th); localStorage.setItem("cename.lang", lg); }, [theme, lang]);
  const p = await ctx.newPage();
  await p.goto(BASE + "/tokenizacion", { waitUntil: "networkidle" });
  await p.waitForTimeout(1200);
  const cols = await p.evaluate(() => {
    const art = document.querySelector(".token-page");
    if (!art) return null;
    const cs = getComputedStyle(art);
    return { display: cs.display, cols: cs.gridTemplateColumns, width: art.getBoundingClientRect().width, nDetails: document.querySelectorAll(".token-page details").length, nOpen: document.querySelectorAll(".token-page details[open]").length };
  });
  if (open) {
    await p.locator(".token-page summary").first().click({ force: true });
    await p.waitForTimeout(300);
  }
  await p.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
  const after = await p.evaluate(() => ({ open: [...document.querySelectorAll(".token-page details")].map(d => d.open), cursor: getComputedStyle(document.querySelector(".token-page summary")).cursor }));
  await ctx.close();
  return { name, cols, after };
}
const r = [];
r.push(await shot(1280, "light", "es", "token-1280-closed"));
r.push(await shot(390, "light", "es", "token-390-closed"));
r.push(await shot(1280, "light", "es", "token-1280-open", true));
r.push(await shot(1280, "dark", "en", "token-1280-dark-en-closed"));
console.log(JSON.stringify(r, null, 2));
await b.close();
