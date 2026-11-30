const DEFAULT_APP_URL = "http://192.168.1.7:3000";

export function getAppBaseUrl(): string {
  const raw = process.env.EXPO_PUBLIC_APP_URL?.trim();
  const url = raw && raw.length > 0 ? raw : DEFAULT_APP_URL;
  return url.replace(/\/+$/, "");
}

export function isSameAppOrigin(targetUrl: string): boolean {
  try {
    const base = new URL(getAppBaseUrl());
    const candidate = new URL(targetUrl);
    return base.origin === candidate.origin;
  } catch {
    return false;
  }
}
