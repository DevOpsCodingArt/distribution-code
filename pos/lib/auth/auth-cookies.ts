import type { NextResponse } from "next/server";
import {
  ACCESS_TOKEN_COOKIE,
  ACCESS_TOKEN_TTL_SECONDS,
  REFRESH_TOKEN_COOKIE,
} from "./jwt";

export const REFRESH_SHORT_TTL_SECONDS = 60 * 60 * 24; // 24 hours
export const REFRESH_LONG_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

export function isHttpsRequest(request: Request): boolean {
  const forwarded = request.headers.get("x-forwarded-proto");
  if (forwarded) {
    return forwarded.split(",")[0].trim() === "https";
  }
  return request.url.startsWith("https://");
}

export function applyAuthCookies(
  response: NextResponse,
  params: {
    accessToken: string;
    rawRefreshToken?: string;
    rememberTerminal?: boolean;
    secure?: boolean;
  }
): void {
  const isSecure = params.secure ?? false;
  response.cookies.set(ACCESS_TOKEN_COOKIE, params.accessToken, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: isSecure,
    maxAge: ACCESS_TOKEN_TTL_SECONDS,
  });

  if (params.rawRefreshToken) {
    response.cookies.set(REFRESH_TOKEN_COOKIE, params.rawRefreshToken, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: isSecure,
      maxAge: params.rememberTerminal
        ? REFRESH_LONG_TTL_SECONDS
        : REFRESH_SHORT_TTL_SECONDS,
    });
  }
}

export function clearAuthCookies(
  response: NextResponse,
  secure = false
): void {
  response.cookies.set(ACCESS_TOKEN_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure,
    maxAge: 0,
  });
  response.cookies.set(REFRESH_TOKEN_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure,
    maxAge: 0,
  });
}
