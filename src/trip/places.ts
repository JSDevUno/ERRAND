import { distanceKm, type LatLng } from '@/engine';
import type { KindId } from '@/language/kinds';
import type { Place } from './model';

/**
 * Starter places. Coordinates are approximate, good enough to estimate travel,
 * and always shown as "tantiya". Users can search for the exact place.
 */
export interface Branch extends Place {
  kind: KindId;
}

const place = (name: string, lat: number, lng: number): Place => ({ name, at: { lat, lng } });
const branch = (kind: KindId, name: string, lat: number, lng: number): Branch => ({
  kind,
  ...place(name, lat, lng),
});

export const BRANCHES: readonly Branch[] = [
  branch('psa', 'PSA East Avenue, Quezon City', 14.642, 121.048),
  branch('psa', 'PSA Pasay, Macapagal Ave', 14.5445, 120.9895),
  branch('psa', 'PSA Muntinlupa, Alabang', 14.4178, 121.047),
  branch('dfa', 'DFA Aseana, Parañaque', 14.5286, 120.9907),
  branch('dfa', 'DFA Megamall, Mandaluyong', 14.5847, 121.0567),
];

export const AREAS: readonly Place[] = [
  place('Cubao, Quezon City', 14.6195, 121.0511),
  place('Fairview, Quezon City', 14.733, 121.058),
  place('Monumento, Caloocan', 14.657, 120.984),
  place('Quiapo, Manila', 14.599, 120.983),
  place('Ayala, Makati', 14.5547, 121.0244),
  place('BGC, Taguig', 14.551, 121.05),
  place('Ortigas, Pasig', 14.586, 121.0615),
  place('Marikina', 14.633, 121.099),
  place('Antipolo, Rizal', 14.587, 121.176),
  place('Pasay Rotonda', 14.5377, 121.0015),
  place('Alabang, Muntinlupa', 14.423, 121.045),
  place('Baguio City', 16.412, 120.593),
  place('Cebu City', 10.3095, 123.8938),
  place('Davao City', 7.069, 125.611),
];

export function branchesNear(kind: KindId, from: LatLng): Branch[] {
  return BRANCHES.filter((item) => item.kind === kind).sort(
    (a, b) => distanceKm(from, a.at) - distanceKm(from, b.at),
  );
}
