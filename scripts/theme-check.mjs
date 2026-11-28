// The theme switch beats prefers-color-scheme: load with the system in dark (and light), pick the other theme,
// check it looks that way, reload, check it stays. Screenshots at 390.
import { chromium } from "playwright";
const BASE = process.env.BASE || "http://localhost:8788";
const OUT = process.env.OUT || "/workspace/cename-shots/v4";
const b = await chromium.launch();
const out = [];
const bg = (p) => p.evaluate(() => getComputedStyle(document.body).backgroundColor + " | " + getComputedStyle(document.documentElement).colorScheme + " | dark=" + document.documentElement.classList.contains("dark"));
for (const [sys, pick, label] of [["dark", "light", "Claro"], ["light", "dark", "Oscuro"]]) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, colorScheme: sys });
  const p = await ctx.newPage();
  for (const path of ["/", "/@kathonejo"]) {
    await p.goto(BASE + path); await p.waitForTimeout(1500);
    const before = await bg(p);
    if (path === "/") await p.getByRole("button", { name: label, exact: true }).click();
    await p.waitForTimeout(400);
    const after = await bg(p);
    const n = path === "/" ? "landing" : "katho";
    await p.screenshot({ path: `${OUT}/theme-sys${sys}-pick${pick}-${n}.png` });
    await p.reload(); await p.waitForTimeout(1500);
    const reloaded = await bg(p);
    await p.screenshot({ path: `${OUT}/theme-sys${sys}-pick${pick}-${n}-reload.png` });
    out.push({ sys, pick, path, before, after, reloaded, stored: await p.evaluate(() => localStorage.getItem("cename.theme")) });
  }
  await ctx.close();
}
console.log(JSON.stringify(out, null, 1));
await b.close();
