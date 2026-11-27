import { randomBytes, scrypt, scryptSync, timingSafeEqual } from "node:crypto";

const KEY_LENGTH = 64;

/**
 * Synchronous `scrypt` hashing for CLI seed/test scripts.
 * Prefer `hashSecretAsync` inside runtime HTTP/API handlers.
 */
export function hashSecret(plainSecret: string): string {
  const salt = randomBytes(16).toString("hex");
  const derivedKey = scryptSync(plainSecret, salt, KEY_LENGTH).toString("hex");
  return `scrypt$${salt}$${derivedKey}`;
}

/**
 * Non-blocking async `scrypt` hashing for runtime API endpoints (never blocks Node event loop).
 */
export function hashSecretAsync(plainSecret: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  return new Promise((resolve, reject) => {
    scrypt(plainSecret, salt, KEY_LENGTH, (err, derivedKey) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(`scrypt$${salt}$${derivedKey.toString("hex")}`);
    });
  });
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
 * Synchronous constant-time verification for CLI tests; prefer `verifySecretAsync` in runtime routes.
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
 * Non-blocking async `scrypt` verification for runtime login, password change, and Manager PIN checks.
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
