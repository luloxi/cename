import { qrMatrix } from "./qr";

export type CertPdfData = {
  certNo: string; title: string; statement: string; image: string | null;
  rows: [string, string][]; bottom: [string, string][]; recordTitle: string; record: [string, string][];
  escrow: [string, string] | null; ipfs: string[]; verifyLabel: string; verifyUrl: string; qrUrl: string; issuedBy: string;
};

const W = 1400, H = 1700;

function jpegPdf(jpeg: Uint8Array, w: number, h: number): Blob {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let len = 0;
  const push = (b: Uint8Array | string) => { const u = typeof b === "string" ? enc.encode(b) : b; parts.push(u); len += u.length; };
  const obj = (n: number, body: string) => { offsets[n] = len; push(n + " 0 obj\n" + body + "\nendobj\n"); };
  push("%PDF-1.4\n");
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  obj(3, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 723] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>");
  offsets[4] = len;
  push("4 0 obj\n<< /Type /XObject /Subtype /Image /Width " + w + " /Height " + h + " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + jpeg.length + " >>\nstream\n");
  push(jpeg);
  push("\nendstream\nendobj\n");
  const content = "q 595 0 0 723 0 0 cm /Im0 Do Q";
  obj(5, "<< /Length " + content.length + " >>\nstream\n" + content + "\nendstream");
  const xref = len;
  let x = "xref\n0 6\n0000000000 65535 f \n";
  for (let i = 1; i <= 5; i++) x += String(offsets[i]).padStart(10, "0") + " 00000 n \n";
  push(x + "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n");
  return new Blob(parts as BlobPart[], { type: "application/pdf" });
}

async function loadImage(src: string | null): Promise<HTMLImageElement | null> {
  if (!src) return null;
  try {
    const res = await fetch(src);
    if (!res.ok) return null;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } catch { return null; }
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const out: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? line + " " + word : word;
    if (ctx.measureText(next).width > max && line) { out.push(line); line = word; } else line = next;
  }
  if (line) out.push(line);
  return out;
}

export async function downloadCertificatePdf(d: CertPdfData, filename: string) {
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  try { await document.fonts.ready; } catch {}
  ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#191715"; ctx.fillRect(0, 0, W, 14);
  const text = (v: string, x: number, y: number, size = 24, weight = 400, color = "#191715", font = "Inter Tight") => {
    ctx.fillStyle = color; ctx.font = weight + " " + size + "px \"" + font + "\", sans-serif"; ctx.fillText(v, x, y);
  };
  const line = (y: number) => { ctx.strokeStyle = "#c9c4b9"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(80, y); ctx.lineTo(1320, y); ctx.stroke(); };
  text("CENAME", 80, 100, 44, 800);
  ctx.textAlign = "right"; text(d.certNo, 1320, 96, 22, 500); ctx.textAlign = "left";
  line(140);
  text(d.title, 80, 215, 52, 500);
  ctx.font = "400 21px \"Inter Tight\", sans-serif";
  const st = wrap(ctx, d.statement, 1240);
  st.forEach((l, i) => text(l, 80, 258 + i * 30, 21, 400, "#625d55"));
  const top = 258 + st.length * 30 + 24;
  const img = await loadImage(d.image);
  if (img) {
    const s = Math.max(560 / img.width, 560 / img.height);
    const sw = 560 / s, sh = 560 / s;
    ctx.save(); ctx.beginPath(); ctx.rect(80, top, 560, 560); ctx.clip();
    ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 80, top, 560, 560);
    ctx.restore();
  }
  const step = Math.min(78, Math.floor(540 / Math.max(1, d.rows.length)));
  d.rows.forEach(([k, v], i) => {
    const y = top + 30 + i * step;
    text(k, 690, y, 18, 400, "#625d55");
    ctx.font = "500 25px \"Inter Tight\", sans-serif";
    wrap(ctx, v, 630).slice(0, 2).forEach((l, j) => text(l, 690, y + 30 + j * 30, 25, 500));
  });
  let y = top + 600;
  line(y);
  y += 44;
  d.bottom.forEach(([k, v]) => { text(k, 80, y, 20, 400, "#625d55"); text(v, 390, y, 21); y += 45; });
  y += 4;
  line(y);
  y += 50;
  text(d.recordTitle.toUpperCase(), 80, y, 19, 500);
  const recTop = y + 50;
  y = recTop;
  const mono = (v: string, x: number, yy: number) => {
    ctx.font = "400 18px monospace";
    const chars = Math.max(20, Math.floor(900 / ctx.measureText("0").width));
    const lines: string[] = [];
    for (let i = 0; i < v.length; i += chars) lines.push(v.slice(i, i + chars));
    lines.forEach((l, i) => text(l, x, yy + i * 26, 18, 400, "#191715", "monospace"));
    return lines.length;
  };
  for (const [k, v] of d.record) {
    text(k, 80, y, 18, 400, "#625d55");
    const n = mono(v, 80, y + 30);
    y += 30 + n * 26 + 22;
  }
  if (d.escrow) { text(d.escrow[0], 80, y, 18, 400, "#625d55"); mono(d.escrow[1], 80, y + 30); y += 78; }
  for (const v of d.ipfs) { text("IPFS", 80, y, 18, 400, "#625d55"); mono(v, 80, y + 30); y += 78; }
  const g = qrMatrix(d.qrUrl);
  const q = 250, cell = q / (g.length + 8);
  ctx.fillStyle = "#191715";
  g.forEach((row, yy) => row.forEach((v, xx) => { if (v) ctx.fillRect(1030 + (xx + 4) * cell, recTop - 20 + (yy + 4) * cell, Math.ceil(cell), Math.ceil(cell)); }));
  text(d.verifyLabel, 1030, recTop + q + 16, 18, 500);
  text(d.verifyUrl, 1030, recTop + q + 42, 15, 400, "#625d55", "monospace");
  line(1570);
  text(d.issuedBy, 80, 1610, 18, 400, "#625d55");
  const blob: Blob = await new Promise((resolve) => canvas.toBlob((b) => resolve(b!), "image/jpeg", 0.92));
  const jpeg = new Uint8Array(await blob.arrayBuffer());
  const pdf = jpegPdf(jpeg, W, H);
  const url = URL.createObjectURL(pdf);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
