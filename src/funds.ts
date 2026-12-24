import type { Commission } from "./stellar";

export type FundRole = "sale" | "purchase";
export type FundFilter = "all" | "sale" | "purchase";
export type FundState = "pending" | "active" | "review" | "done" | "refunded";

export type FundRow = {
  key: string;
  id: number;
  role: FundRole;
  title: string;
  counterparty: string;
  counterpartySlug?: string;
  createdAt: number;
  status: number;
  state: FundState;
  stages: number;
  total: bigint;
  released: bigint;
  refunded: bigint;
  certId: number;
  href: string;
  certHref: string | null;
};

export type FundInput = Commission & { slug?: string; artistName?: string; collectorName?: string };

export function stagesPaid(c: { status: number; total: bigint; released: bigint }): number {
  if (c.status === 7) {
    const q = c.total / 4n;
    return q > 0n ? Math.min(4, Number(c.released / q)) : 0;
  }
  if (c.status >= 6) return 4;
  if (c.status >= 4) return 3;
  if (c.status >= 3) return 2;
  if (c.status >= 1) return 1;
  return 0;
}

export function stateOf(status: number): FundState {
  if (status === 6) return "done";
  if (status === 7) return "refunded";
  if (status === 2 || status === 5) return "review";
  if (status === 0) return "pending";
  return "active";
}

const held = (c: { status: number; total: bigint; released: bigint; refunded: bigint }) =>
  c.status === 6 || c.status === 7 ? 0n : c.total - c.released - c.refunded > 0n ? c.total - c.released - c.refunded : 0n;

export function fundRows(items: FundInput[], mine: string[]): FundRow[] {
  const rows: FundRow[] = [];
  for (const c of items) {
    const base = c.slug ? `/@${c.slug}` : "/@kathonejo";
    const common = {
      id: c.id, title: c.title, createdAt: Number(c.created_at), status: c.status, state: stateOf(c.status), stages: stagesPaid(c),
      total: c.total, released: c.released, refunded: c.refunded, certId: c.cert_id,
      href: `${base}#/encargo/${c.id}`,
      certHref: c.status === 6 && c.cert_id ? `${base}#/certificado/${c.cert_id}` : null,
    };
    const buyer = mine.includes(c.collector), seller = mine.includes(c.artist);
    if (seller) rows.push({ ...common, key: `${c.id}-sale`, role: "sale", counterparty: c.collectorName || "", counterpartySlug: undefined });
    if (buyer) rows.push({ ...common, key: `${c.id}-purchase`, role: "purchase", counterparty: c.artistName || "", counterpartySlug: c.slug });
  }
  return rows.sort((a, b) => b.createdAt - a.createdAt || b.id - a.id);
}

export function filterRows(rows: FundRow[], f: FundFilter): FundRow[] {
  return f === "all" ? rows : rows.filter((r) => r.role === f);
}

export type FundSummary = { inProgress: bigint; collected: bigint; bought: bigint; sales: number; purchases: number };

export function summarize(rows: FundRow[]): FundSummary {
  const s: FundSummary = { inProgress: 0n, collected: 0n, bought: 0n, sales: 0, purchases: 0 };
  const seen = new Set<number>();
  for (const r of rows) {
    if (!seen.has(r.id)) { seen.add(r.id); s.inProgress += held(r); }
    if (r.role === "sale") { s.sales++; s.collected += r.released; }
    else { s.purchases++; s.bought += r.total - r.refunded > 0n ? r.total - r.refunded : 0n; }
  }
  return s;
}
