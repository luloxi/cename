export type CommissionRole = "buyer" | "artist" | "other";

const ES = [
  { buyer: (a: string) => `Esperando a ${a}`, artist: "Te toca responder" },
  { buyer: (a: string) => `${a} prepara los bocetos`, artist: "Te toca mandar los bocetos" },
  { buyer: "Te toca revisar los bocetos", artist: "Esperando la revisión de los bocetos" },
  { buyer: (a: string) => `${a} prepara el JPG`, artist: "Te toca entregar el JPG" },
  { buyer: (a: string) => `${a} prepara los finales`, artist: "Te toca entregar los finales" },
  { buyer: "Te toca revisar los finales", artist: "Esperando la revisión de los finales" },
  { buyer: "Completada", artist: "Completada" },
  { buyer: "Reembolsada", artist: "Reembolsada" },
];
const EN = [
  { buyer: (a: string) => `Waiting for ${a}`, artist: "Your turn to reply" },
  { buyer: (a: string) => `${a} is preparing the sketches`, artist: "Your turn to send the sketches" },
  { buyer: "Your turn to review the sketches", artist: "Waiting for the sketch review" },
  { buyer: (a: string) => `${a} is preparing the JPG`, artist: "Your turn to deliver the JPG" },
  { buyer: (a: string) => `${a} is preparing the finals`, artist: "Your turn to deliver the finals" },
  { buyer: "Your turn to review the finals", artist: "Waiting for the final review" },
  { buyer: "Completed", artist: "Completed" },
  { buyer: "Refunded", artist: "Refunded" },
];

export function commissionRole(mine: readonly string[], c: { collector: string; artist: string }): CommissionRole {
  if (mine.includes(c.artist)) return "artist";
  if (mine.includes(c.collector)) return "buyer";
  return "other";
}

export function commissionStatusLabel(status: number, role: CommissionRole, artist: string, lang: string): string {
  const rows = lang === "en" ? EN : ES;
  const row = rows[status] ?? rows[0];
  const side = role === "artist" ? row.artist : row.buyer;
  return typeof side === "function" ? side(artist) : side;
}

export function artistHandle(slug: string | undefined, name: string): string {
  return slug ? "@" + slug : name;
}
