import * as Location from "expo-location";

export interface NativeGpsResult {
  ok: boolean;
  latitude?: number;
  longitude?: number;
  accuracyMeters?: number | null;
  error?: string;
}

export async function requestCurrentGpsCoords(): Promise<NativeGpsResult> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== "granted") {
      return { ok: false, error: "Location permission denied." };
    }
    const pos = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    return {
      ok: true,
      latitude: pos.coords.latitude,
      longitude: pos.coords.longitude,
      accuracyMeters: pos.coords.accuracy,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unable to determine GPS coordinates.",
    };
  }
}
