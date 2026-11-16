import { randomBytes, scrypt, scryptSync, timingSafeEqual } from "node:crypto";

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

function parseScryptParts(storedHash: string | null | undefined): {
  salt: string;
  expectedBuffer: Buffer;
} | null {
  if (!storedHash || !storedHash.startsWith("scrypt$")) {
    return null;
  }

  const parts = storedHash.split("$");
  if (parts.length !== 3) {
    return null;
  }

  const [, salt, keyHex] = parts;
  if (!salt || !keyHex) {
    return null;
  }

  return { salt, expectedBuffer: Buffer.from(keyHex, "hex") };
}

/**
 * Verifies a plaintext secret against a stored `scrypt$...` hash in constant time.
 */
export function verifySecret(
  plainSecret: string,
  storedHash: string | null | undefined
): boolean {
  const parsed = parseScryptParts(storedHash);
  if (!parsed) {
    return false;
  }

  const actualBuffer = scryptSync(
    plainSecret,
    parsed.salt,
    parsed.expectedBuffer.length
  );
  if (parsed.expectedBuffer.length !== actualBuffer.length) {
    return false;
  }

  return timingSafeEqual(parsed.expectedBuffer, actualBuffer);
}

/**
 * Non-blocking async `scrypt` verification for high-concurrency login endpoints.
 */
export function verifySecretAsync(
  plainSecret: string,
  storedHash: string | null | undefined
): Promise<boolean> {
  const parsed = parseScryptParts(storedHash);
  if (!parsed) {
    return Promise.resolve(false);
  }

  return new Promise((resolve, reject) => {
    scrypt(
      plainSecret,
      parsed.salt,
      parsed.expectedBuffer.length,
      (err, actualBuffer) => {
        if (err) {
          reject(err);
          return;
        }
        if (parsed.expectedBuffer.length !== actualBuffer.length) {
          resolve(false);
          return;
        }
        resolve(timingSafeEqual(parsed.expectedBuffer, actualBuffer));
      }
    );
  });
}
