import type { PersonaRoleType } from "./permissions-catalog";

export const ACCESS_TOKEN_COOKIE = "dms_access_token";
export const REFRESH_TOKEN_COOKIE = "dms_refresh_token";
export const ACCESS_TOKEN_TTL_SECONDS = 60 * 15; // 15 minutes (auto-refreshed via refresh cookie)

export interface AccessTokenClaims {
  sub: string;
  sid?: string | null;
  activeTenantId: string;
  tenantSlug: string;
  membershipId: string;
  branchId: string | null;
  roleType: PersonaRoleType;
  linkedCustomerId: string | null;
  homeRoute: string;
  permissions: string[];
  iat: number;
  exp: number;
}

const DEFAULT_DEV_SECRET = "nexapos-dev-only-jwt-secret-change-in-production";

let cachedKeyBundle: {
  secret: string;
  signKeyPromise: Promise<CryptoKey>;
  verifyKeyPromise: Promise<CryptoKey>;
} | null = null;
let warnedWeakSecret = false;

function isPlaceholderJwtSecret(secret: string): boolean {
  const lower = secret.trim().toLowerCase();
  return (
    lower.length < 32 ||
    lower === DEFAULT_DEV_SECRET ||
    lower.includes("replace-with-") ||
    lower.includes("change-in-production") ||
    lower.includes("placeholder")
  );
}

export function getJwtSecretStatus(): "configured" | "placeholder_warning" {
  const configured = process.env.AUTH_JWT_SECRET?.trim() ?? "";
  return isPlaceholderJwtSecret(configured) ? "placeholder_warning" : "configured";
}

function getJwtSecretString(): string {
  const configured = process.env.AUTH_JWT_SECRET?.trim() ?? "";
  if (isPlaceholderJwtSecret(configured)) {
    if (process.env.FORCE_STRICT_JWT_SECRET === "true") {
      throw new Error("FATAL_CONFIG: AUTH_JWT_SECRET must be a unique 32+ char secret (not placeholder).");
    }
    if (!warnedWeakSecret) {
      warnedWeakSecret = true;
      console.warn(
        "[SECURITY_WARNING] AUTH_JWT_SECRET is missing, short (<32 chars), or still uses a placeholder template string. Generate a strong secret before production deployment."
      );
    }
  }
  if (configured.length >= 32) {
    return configured;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "FATAL_CONFIG: AUTH_JWT_SECRET (>= 32 characters) must be set in production."
    );
  }
  return configured || DEFAULT_DEV_SECRET;
}

function getKeyBundle(): {
  signKeyPromise: Promise<CryptoKey>;
  verifyKeyPromise: Promise<CryptoKey>;
} {
  const secret = getJwtSecretString();
  if (!cachedKeyBundle || cachedKeyBundle.secret !== secret) {
    const keyBytes = new TextEncoder().encode(secret);
    cachedKeyBundle = {
      secret,
      signKeyPromise: crypto.subtle.importKey(
        "raw",
        keyBytes,
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["sign"]
      ),
      verifyKeyPromise: crypto.subtle.importKey(
        "raw",
        keyBytes,
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["verify"]
      ),
    };
  }
  return cachedKeyBundle;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(str: string): Uint8Array<ArrayBuffer> {
  const normalized = str.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Signs an Edge- and Node-compatible HS256 JWT access token via cached Web Crypto key.
 */
export async function signAccessToken(
  claims: Omit<AccessTokenClaims, "iat" | "exp">
): Promise<string> {
  const nowSec = Math.floor(Date.now() / 1000);
  const fullClaims: AccessTokenClaims = {
    ...claims,
    iat: nowSec,
    exp: nowSec + ACCESS_TOKEN_TTL_SECONDS,
  };

  const encoder = new TextEncoder();
  const headerSegment = toBase64Url(
    encoder.encode(JSON.stringify({ alg: "HS256", typ: "JWT" }))
  );
  const payloadSegment = toBase64Url(
    encoder.encode(JSON.stringify(fullClaims))
  );
  const signingInput = `${headerSegment}.${payloadSegment}`;

  const key = await getKeyBundle().signKeyPromise;
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(signingInput)
  );
  const signatureSegment = toBase64Url(new Uint8Array(signature));

  return `${signingInput}.${signatureSegment}`;
}

/**
 * Verifies an HS256 JWT access token using cached Web Crypto key (safe in proxy.ts & Node).
 */
export async function verifyAccessToken(
  token: string
): Promise<AccessTokenClaims | null> {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;

    const [headerSegment, payloadSegment, signatureSegment] = parts;
    if (!headerSegment || !payloadSegment || !signatureSegment) return null;

    const headerJson = new TextDecoder().decode(fromBase64Url(headerSegment));
    const header = JSON.parse(headerJson) as { alg?: unknown; typ?: unknown };
    if (header.alg !== "HS256" || header.typ !== "JWT") return null;

    const key = await getKeyBundle().verifyKeyPromise;
    const signingInput = new TextEncoder().encode(
      `${headerSegment}.${payloadSegment}`
    );
    const signatureBytes = fromBase64Url(signatureSegment);

    const isValid = await crypto.subtle.verify(
      "HMAC",
      key,
      signatureBytes,
      signingInput
    );
    if (!isValid) return null;

    const payloadJson = new TextDecoder().decode(
      fromBase64Url(payloadSegment)
    );
    const payload = JSON.parse(payloadJson) as Partial<AccessTokenClaims>;

    if (
      typeof payload.sub !== "string" ||
      typeof payload.activeTenantId !== "string" ||
      typeof payload.tenantSlug !== "string" ||
      typeof payload.membershipId !== "string" ||
      typeof payload.roleType !== "string" ||
      typeof payload.homeRoute !== "string" ||
      typeof payload.exp !== "number"
    ) {
      return null;
    }

    if (payload.exp <= Math.floor(Date.now() / 1000)) {
      return null;
    }

    return {
      sub: payload.sub,
      sid: typeof payload.sid === "string" ? payload.sid : null,
      activeTenantId: payload.activeTenantId,
      tenantSlug: payload.tenantSlug,
      membershipId: payload.membershipId,
      branchId: typeof payload.branchId === "string" ? payload.branchId : null,
      roleType: payload.roleType as PersonaRoleType,
      linkedCustomerId:
        typeof payload.linkedCustomerId === "string"
          ? payload.linkedCustomerId
          : null,
      homeRoute: payload.homeRoute,
      permissions: Array.isArray(payload.permissions)
        ? payload.permissions.filter((p): p is string => typeof p === "string")
        : [],
      iat: typeof payload.iat === "number" ? payload.iat : 0,
      exp: payload.exp,
    };
  } catch {
    return null;
  }
}
