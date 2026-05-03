import { base58Encode } from "./base58.js";

const BASE64_RE = /^[A-Za-z0-9+/]*={0,2}$/;

export class TransactionPayloadError extends Error {
  constructor(message, code = -32602) {
    super(message);
    this.name = "TransactionPayloadError";
    this.code = code;
  }
}

export function normalizeBase64Transaction(value, { maxTransactionBytes = 1400 } = {}) {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new TransactionPayloadError("invalid params: missing transaction string");
  }

  const trimmed = value.trim();
  if (!BASE64_RE.test(trimmed) || trimmed.length % 4 === 1) {
    throw new TransactionPayloadError("invalid params: transaction is not valid base64");
  }

  let bytes;
  try {
    bytes = Buffer.from(trimmed, "base64");
  } catch {
    throw new TransactionPayloadError("invalid params: transaction is not valid base64");
  }

  if (bytes.length === 0) {
    throw new TransactionPayloadError("invalid params: transaction is empty");
  }
  if (bytes.length < 64) {
    throw new TransactionPayloadError("invalid params: transaction bytes missing signature");
  }
  if (bytes.length > maxTransactionBytes) {
    throw new TransactionPayloadError("invalid params: transaction exceeds max size");
  }

  const canonical = bytes.toString("base64");
  if (Buffer.from(canonical, "base64").compare(bytes) !== 0) {
    throw new TransactionPayloadError("invalid params: transaction is not valid base64");
  }

  return {
    base64: canonical,
    bytes,
    signature: base58Encode(bytes.subarray(0, 64))
  };
}
