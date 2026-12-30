import * as Location from 'expo-location';

import type { Place } from '@/trip/model';

/** Indoors, the phone may never find its position, so waiting has a limit. */
const WAIT_MS = 15_000;
const RECENT_MS = 10 * 60_000;

export type LocationResult = { ok: true; place: Place } | { ok: false; reason: 'denied' | 'off' };

async function freshPosition(): Promise<Location.LocationObject | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), WAIT_MS);
  });
  // High also uses the GPS chip. Lower settings fail on phones that only have GPS turned on.
  const read = (mayShowUserSettingsDialog: boolean) =>
    Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.High,
      mayShowUserSettingsDialog,
    });
  // Phones without Google services cannot show the dialog, but still have GPS.
  const reading = read(true)
    .catch(() => read(false))
    .catch((e: unknown) => { console.error("DIAG loc " + String(e)); return null; });
  try {
    return await Promise.race([reading, limit]);
  } finally {
    clearTimeout(timer);
  }
}

/** Asks once, reads the position once, and does not track in the background. */
export async function currentPlace(label: string): Promise<LocationResult> {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) return { ok: false, reason: 'denied' };
  try {
    const position =
      (await freshPosition()) ??
      (await Location.getLastKnownPositionAsync({ maxAge: RECENT_MS, requiredAccuracy: 500 }));
    if (!position) return { ok: false, reason: 'off' };
    const { latitude, longitude } = position.coords;
    return { ok: true, place: { name: label, at: { lat: latitude, lng: longitude } } };
  } catch (e) {
    console.error("DIAG loc2 " + String(e));
    return { ok: false, reason: 'off' };
  }
}
