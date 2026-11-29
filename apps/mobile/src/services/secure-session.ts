import * as SecureStore from "expo-secure-store";

const SESSION_META_KEY = "nexapos_mobile_session_meta_v1";

export interface StoredMobileSessionMeta {
  tenantSlug: string;
  userId: string;
  savedAtIso: string;
}

export async function saveSecureSessionMeta(
  meta: StoredMobileSessionMeta
): Promise<void> {
  await SecureStore.setItemAsync(SESSION_META_KEY, JSON.stringify(meta));
}

export async function loadSecureSessionMeta(): Promise<StoredMobileSessionMeta | null> {
  const raw = await SecureStore.getItemAsync(SESSION_META_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredMobileSessionMeta;
  } catch {
    return null;
  }
}

export async function clearSecureSessionMeta(): Promise<void> {
  await SecureStore.deleteItemAsync(SESSION_META_KEY);
}
