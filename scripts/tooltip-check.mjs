import { chromium } from "playwright";
const B = process.env.BASE; const b = await chromium.launch();
for (const [W, mobile] of [[390, true], [1280, false]]) {
  const ctx = await b.newContext({ viewport: { width: W, height: 844 }, hasTouch: mobile });
  const p = await ctx.newPage(); await p.goto(B + "/@kathonejo"); await p.waitForTimeout(1500);
  await p.evaluate(() => { const e = document.querySelector("#encargar .lede"); scrollTo(0, e.getBoundingClientRect().top + scrollY - 200); });
  if (mobile) await p.locator(".tip-btn").tap(); else await p.locator(".tip-btn").hover();
  await p.waitForTimeout(300);
  const vis = await p.locator(".tip-box").isVisible();
  const box = await p.locator(".tip-box").boundingBox();
  await p.screenshot({ path: `/workspace/cename-shots/v4/deck/tooltip-${W}.png` });
  console.log(W, vis, JSON.stringify(box));
}
await b.close();
