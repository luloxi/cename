declare module "./uqr.mjs" {
  export function encode(data: string | readonly number[], opts?: { ecc?: "L" | "M" | "Q" | "H"; border?: number }): { version: number; size: number; data: boolean[][] };
}
