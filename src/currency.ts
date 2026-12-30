export type PriceCurrency = "USDC" | "ARS";
export type PriceFields = { priceCurrency?: PriceCurrency; priceArs?: number };
export type Priced = PriceFields & { priceUsdc: number };

export type ExchangeRate = {
  rate: number;
  source: "dolarapi" | "criptoya" | "saved";
  updatedAt: string;
  fetchedAt: number;
};

export type SavedPrice = {
  currency: PriceCurrency;
  priceArs: number | null;
  priceUsdc: number;
  exchangeRate: number | null;
  rateSource: string | null;
  at: number;
};

export const validRate = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;
export const roundUsdc = (n: number): number => Math.round(n * 100 + 1e-8) / 100;
export const toArs = (usdc: number, rate: number): number => Math.round(usdc * rate);
export const toUsdc = (ars: number, rate: number): number => roundUsdc(ars / rate);
export const isArs = (p: PriceFields | null | undefined): boolean => p?.priceCurrency === "ARS";

export function priceFields(p: PriceFields): PriceFields {
  if (p.priceCurrency === "ARS") return { priceCurrency: "ARS", priceArs: p.priceArs };
  if (p.priceCurrency === "USDC") return { priceCurrency: "USDC" };
  return {};
}

export function currentUsdc(p: Priced, rate?: number | null): number {
  if (p.priceCurrency === "ARS" && validRate(p.priceArs) && validRate(rate)) return toUsdc(p.priceArs, rate);
  return p.priceUsdc;
}

export function withRate<T extends Priced>(p: T, rate?: number | null): T {
  return isArs(p) && validRate(rate) ? { ...p, priceUsdc: currentUsdc(p, rate) } : p;
}

export const CURRENCY_TERMS = {
  es: ["Moneda del pago y tipo de cambio", "El pago de cada encargo queda guardado y se libera en USDC. El precio en pesos es una referencia que se convierte a USDC con la cotización del dólar cripto del momento en que quien encarga firma, y ese monto queda fijo para el encargo. El valor en pesos queda sujeto a las variaciones del tipo de cambio."],
  en: ["Payment currency and exchange rate", "The payment for each commission is held and released in USDC. The price in Argentine pesos is a reference converted to USDC at the crypto dollar rate at the time the person commissioning signs, and that amount is fixed for the commission. The value in Argentine pesos is subject to changes in the exchange rate."],
} as const;
