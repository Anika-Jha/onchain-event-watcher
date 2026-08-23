import { keccak256, toBytes } from "viem";

export function eventSignatureToTopic(
  signature: string
): string {
  const normalized = signature.trim();

  if (!normalized) {
    throw new Error("Event signature cannot be empty.");
  }

  return keccak256(toBytes(normalized));
}