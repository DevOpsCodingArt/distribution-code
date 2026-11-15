import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const KEY_LENGTH = 64;

/**
 * Hashes a password or Manager Override PIN using Node's native `crypto.scryptSync`.
 * Format: `scrypt$<saltHex>$<derivedKeyHex>`
 */
export function hashSecret(plainSecret: string): string {
  const salt = randomBytes(16).toString("hex");
  const derivedKey = scryptSync(plainSecret, salt, KEY_LENGTH).toString("hex");
  return `scrypt$${salt}$${derivedKey}`;
}

/**
 * Verifies a plaintext secret against a stored `scrypt$...` hash in constant time.
 */
export function verifySecret(
  plainSecret: string,
  storedHash: string | null | undefined
): boolean {
  if (!storedHash || !storedHash.startsWith("scrypt$")) {
    return false;
  }

  const parts = storedHash.split("$");
  if (parts.length !== 3) {
    return false;
  }

  const [, salt, keyHex] = parts;
  if (!salt || !keyHex) {
    return false;
  }

  const expectedBuffer = Buffer.from(keyHex, "hex");
  const actualBuffer = scryptSync(plainSecret, salt, expectedBuffer.length);

  if (expectedBuffer.length !== actualBuffer.length) {
    return false;
  }

  return timingSafeEqual(expectedBuffer, actualBuffer);
}
