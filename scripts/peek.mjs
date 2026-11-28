import { chromium } from "playwright";
const b = await chromium.launch();
for (const W of [390, 1280]) { const p = await b.newPage({ viewport: { width: W, height: W < 600 ? 844 : 900 } }); await p.goto(process.env.BASE || "http://localhost:8788"); await p.waitForTimeout(2500); await p.screenshot({ path: `/tmp/peek-${W}.png`, fullPage: true }); }
await b.close();
