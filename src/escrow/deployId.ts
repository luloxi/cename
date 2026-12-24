import { StrKey } from "@stellar/stellar-sdk";

export function deployedContractId(v: unknown): string | undefined {
  const id = typeof v === "string" ? v : Array.isArray(v) && typeof v[0] === "string" ? v[0] : undefined;
  return id && StrKey.isValidContract(id) ? id : undefined;
}
