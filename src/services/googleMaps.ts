import { canUseExpressway, type LatLng, type Ride } from '@/engine';
import type { BaseRules } from '@/rules/schema';

/** Opens directions by link, so no Google key or billing is needed. */
export function directionsUrl(destination: LatLng | string, ride: Ride, rules: BaseRules): string {
  const target =
    typeof destination === 'string' ? destination : `${destination.lat},${destination.lng}`;
  const mode = { commute: 'transit', motor: 'two-wheeler', car: 'driving' }[ride.type];
  const url = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(target)}&travelmode=${mode}`;
  return canUseExpressway(ride, rules) ? url : `${url}&avoid=highways%2Ctolls`;
}

/** Opens the place on Google Maps, where its current hours are shown. */
export function placeUrl(name: string, at: LatLng | null): string {
  const query = at ? `${name} ${at.lat.toFixed(4)},${at.lng.toFixed(4)}` : name;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
