// In-browser QR (no network). Matrix from the MIT-licensed `uqr` encoder (src/vendor/uqr.mjs).
// Dark modules on a light pastel card so the code stays scannable in both themes.
import { encode } from "./vendor/uqr.mjs";

export const QR_DARK = "#1C1C1C";
export const QR_LIGHT = "#F7F0DC";

/** Core matrix without the quiet zone. */
export function qrMatrix(text: string): boolean[][] {
  return encode(text, { ecc: "M", border: 0 }).data;
}

export function drawQr(canvas: HTMLCanvasElement, text: string, px = 180) {
  const g = qrMatrix(text);
  const quiet = 4;
  const dim = g.length + quiet * 2;
  const scale = Math.max(2, Math.floor(px / dim));
  const size = dim * scale;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = QR_LIGHT;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = QR_DARK;
  for (let y = 0; y < g.length; y++) for (let x = 0; x < g.length; x++) {
    if (g[y][x]) ctx.fillRect((x + quiet) * scale, (y + quiet) * scale, scale, scale);
  }
}

export function qrPngUrl(text: string, px = 1024): string {
  const c = document.createElement("canvas");
  drawQr(c, text, px);
  return c.toDataURL("image/png");
}
