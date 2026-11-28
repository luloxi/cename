export const ESCROW_ERRORS = [
  "not_configured", "bad_request", "not_found", "forbidden", "bad_state", "bad_price",
  "deadline_passed", "deadline_not_reached", "provider_rejected", "provider_unavailable",
] as const;
export type EscrowErrorCode = (typeof ESCROW_ERRORS)[number];

export class EscrowError extends Error {
  readonly code: EscrowErrorCode;
  readonly detail?: string;
  constructor(code: EscrowErrorCode, detail?: string) {
    super(detail ? `${code}: ${detail}` : code);
    this.name = "EscrowError";
    this.code = code;
    this.detail = detail;
  }
  static is(e: unknown): e is EscrowError {
    return e instanceof EscrowError;
  }
}

export const isEscrowErrorCode = (v: unknown): v is EscrowErrorCode => typeof v === "string" && (ESCROW_ERRORS as readonly string[]).includes(v);

export const HTTP_STATUS: Record<EscrowErrorCode, number> = {
  not_configured: 503, bad_request: 400, not_found: 404, forbidden: 403, bad_state: 409, bad_price: 400,
  deadline_passed: 409, deadline_not_reached: 409, provider_rejected: 502, provider_unavailable: 503,
};
