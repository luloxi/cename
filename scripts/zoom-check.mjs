// Work viewer: pinch + double tap at 390 (touch), wheel + click + drag at 1280, Esc / arrows, full-resolution image.
import { chromium } from "playwright";
const BASE = process.env.BASE || "http://localhost:8787";
const OUT = "/workspace/cename-shots/v4";
const b = await chromium.launch();
const res = {};
const scale = (p) => p.$eval(".zoom-stage", (e) => +e.dataset.scale);
const tf = (p) => p.$eval(".zoom-stage img", (e) => e.style.transform);
async function open(p) {
  await p.goto(BASE + "/@kathonejo"); await p.waitForTimeout(1200);
  await p.locator("button.work").first().scrollIntoViewIfNeeded(); await p.locator("button.work").first().click();
  await p.waitForSelector(".zoom-stage img"); await p.waitForFunction(() => document.querySelector(".zoom-stage img").complete);
}
// phone
{
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const p = await ctx.newPage(); await open(p);
  const st = await p.$eval(".zoom-stage", (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; });
  const fig = await p.$eval(".lightbox figure", (e) => { const r = e.getBoundingClientRect(); return [r.width, r.height]; });
  const nat = await p.$eval(".zoom-stage img", (e) => [e.naturalWidth, e.naturalHeight, e.currentSrc]);
  await p.screenshot({ path: `${OUT}/zoom-390-open.png` });
  const cdp = await ctx.newCDPSession(p);
  const tp = (pts) => pts.map(([x, y], i) => ({ x, y, id: i }));
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: tp([[st.x - 30, st.y], [st.x + 30, st.y]]) });
  for (let k = 1; k <= 10; k++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: tp([[st.x - 30 - k * 9, st.y], [st.x + 30 + k * 9, st.y]]) }); await p.waitForTimeout(16); }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  const afterPinch = await scale(p);
  const pageZoom = await p.evaluate(() => visualViewport.scale);
  await p.screenshot({ path: `${OUT}/zoom-390-pinch.png` });
  // drag with one finger
  const t0 = await tf(p);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: tp([[st.x, st.y]]) });
  for (let k = 1; k <= 8; k++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: tp([[st.x + k * 8, st.y + k * 6]]) }); await p.waitForTimeout(16); }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  const t1 = await tf(p);
  // double tap resets, double tap again zooms
  await p.touchscreen.tap(st.x, st.y); await p.waitForTimeout(80); await p.touchscreen.tap(st.x, st.y); await p.waitForTimeout(150);
  const afterDbl1 = await scale(p);
  await p.touchscreen.tap(st.x, st.y); await p.waitForTimeout(80); await p.touchscreen.tap(st.x, st.y); await p.waitForTimeout(150);
  const afterDbl2 = await scale(p);
  await p.screenshot({ path: `${OUT}/zoom-390-doubletap.png` });
  const navBtns = await p.$$eval(".lb-nav button", (bs) => bs.map((x) => x.textContent));
  res.phone = { figure: fig, stage: [st.w, st.h], natural: nat, afterPinch, pageZoom, panned: t0 !== t1, afterDbl1, afterDbl2, navBtns };
  await ctx.close();
}
// computer
{
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: "dark" });
  await ctx.addInitScript(() => localStorage.setItem("cename.theme", "dark"));
  const p = await ctx.newPage(); await open(p);
  const st = await p.$eval(".zoom-stage", (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  const fig = await p.$eval(".lightbox figure", (e) => { const r = e.getBoundingClientRect(); return [r.width, r.height]; });
  await p.screenshot({ path: `${OUT}/zoom-1280-open.png` });
  await p.mouse.move(st.x + 80, st.y - 60); for (let k = 0; k < 4; k++) { await p.mouse.wheel(0, -200); await p.waitForTimeout(40); }
  const afterWheel = await scale(p);
  const pageScroll = await p.evaluate(() => scrollY);
  const t0 = await tf(p);
  await p.mouse.move(st.x, st.y); await p.mouse.down(); await p.mouse.move(st.x + 120, st.y + 80, { steps: 8 }); await p.mouse.up();
  const t1 = await tf(p); const afterDrag = await scale(p);
  await p.screenshot({ path: `${OUT}/zoom-1280-wheel-drag.png` });
  await p.mouse.click(st.x, st.y); await p.waitForTimeout(100); const afterClick1 = await scale(p);
  await p.mouse.click(st.x - 100, st.y - 100); await p.waitForTimeout(100); const afterClick2 = await scale(p);
  await p.screenshot({ path: `${OUT}/zoom-1280-click.png` });
  const title0 = await p.$eval(".lightbox figcaption b", (e) => e.textContent);
  await p.keyboard.press("ArrowRight"); await p.waitForTimeout(200);
  const title1 = await p.$eval(".lightbox figcaption b", (e) => e.textContent); const scaleNext = await scale(p);
  await p.keyboard.press("ArrowLeft"); await p.waitForTimeout(200);
  const title2 = await p.$eval(".lightbox figcaption b", (e) => e.textContent);
  await p.locator(".lb-nav button").nth(2).click(); await p.waitForTimeout(200);
  const title3 = await p.$eval(".lightbox figcaption b", (e) => e.textContent);
  await p.keyboard.press("Escape"); await p.waitForTimeout(200);
  const closed = !(await p.$(".lightbox"));
  const overflowAfter = await p.evaluate(() => document.documentElement.classList.contains("lb-open"));
  res.computer = { figure: fig, afterWheel, pageScroll, panned: t0 !== t1, afterDrag, afterClick1, afterClick2, arrows: [title0, title1, title2, title3], scaleResetOnNext: scaleNext, escCloses: closed, scrollLockLeft: overflowAfter };
  await ctx.close();
}
await b.close();
console.log(JSON.stringify(res, null, 1));
