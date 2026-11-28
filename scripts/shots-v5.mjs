// Before/after shots for the v5 redesign. BASE=… OUT=… node scripts/shots-v5.mjs
import { chromium } from "playwright";
const BASE = process.env.BASE, OUT = process.env.OUT || "/workspace/cename-shots/v5/after";
const pages = [["landing","/"],["perfil","/@kathonejo"],["carta","/@kathonejo#/encargar/boceto"],["ticket","/@kathonejo#/encargo/33"],["mis-encargos","/mis-encargos"],["crear","/crear"]];
const b = await chromium.launch();
for (const theme of ["light","dark"]) for (const W of [390,1280]) {
  const ctx = await b.newContext({ viewport: { width: W, height: W<600?844:800 }, colorScheme: theme });
  await ctx.addInitScript((t)=>{localStorage.setItem("cename.theme",t);localStorage.setItem("cename.lang","es")},theme);
  const p = await ctx.newPage();
  for (const [n,u] of pages) { await p.goto(BASE+u); await p.waitForTimeout(1800); await p.screenshot({ path: `${OUT}/${W}-${theme}-${n}.png`, fullPage: process.env.FULL==="1" }); }
  // login modal and menu
  await p.goto(BASE+"/@kathonejo"); await p.waitForTimeout(1200);
  await p.locator(".cp-login").click(); await p.waitForTimeout(500); await p.screenshot({ path: `${OUT}/${W}-${theme}-login.png` });
  await ctx.close();
}
await b.close();
