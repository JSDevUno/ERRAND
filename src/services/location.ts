import * as Location from 'expo-location';

import type { Place } from '@/trip/model';

export type LocationResult = { ok: true; place: Place } | { ok: false; reason: 'denied' | 'off' };

/** Asks once, reads the position once, and does not track in the background. */
export async function currentPlace(label: string): Promise<LocationResult> {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) return { ok: false, reason: 'denied' };
  try {
    const { coords } = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    return {
      ok: true,
      place: { name: label, at: { lat: coords.latitude, lng: coords.longitude } },
    };
  } catch {
    return { ok: false, reason: 'off' };
  }
}
