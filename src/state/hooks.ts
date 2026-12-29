import { router, useLocalSearchParams } from 'expo-router';
import { useNetworkState } from 'expo-network';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';

import type { PlanResult } from '@/engine';
import { itemName, type Text, textFor } from '@/i18n';
import { ai } from '@/services/ai';
import type { AiStatus } from '@/services/ai.types';
import { refreshStops } from '@/services/refresh';
import { hasRoads, loadRoads, roadLookup } from '@/services/roads';
import type { Trip, TripStop } from '@/trip/model';
import { type Context, solveTrip } from '@/trip/trip';
import { useApp } from './store';

export function useText(): Text {
  return textFor(useApp((state) => state.settings.language));
}

export function useItemName(): (id: string) => string {
  const text = useText();
  const items = useApp((state) => state.items);
  return (id) => itemName(id, items.find((item) => item.id === id)?.name ?? null, text);
}

export function useAiStatus(): AiStatus {
  return useSyncExternalStore(ai.subscribe, ai.status, ai.status);
}

/** False only when the phone is sure it has no internet. */
export function useOnline(): boolean {
  const { isConnected, isInternetReachable } = useNetworkState();
  return isConnected !== false && isInternetReachable !== false;
}

const pointsOf = (trip: Trip) =>
  trip.start
    ? [trip.start.at, ...trip.stops.flatMap((s) => (s.place && !s.isNearby ? [s.place.at] : []))]
    : [];

/** What the planner needs to know besides the trip itself. */
export function useContext(trip: Trip | undefined): Context {
  const items = useApp((state) => state.items);
  const settings = useApp((state) => state.settings);
  const roadsVersion = useApp((state) => state.roadsVersion);
  const roadsLoaded = useApp((state) => state.roadsLoaded);
  const { usesRoadTimes, lastRideHome } = settings;
  const isOnline = useOnline();

  useEffect(() => {
    if (!usesRoadTimes || !isOnline || !trip || hasRoads(pointsOf(trip), trip.ride)) return;
    void loadRoads(pointsOf(trip), trip.ride).then((isLoaded) => isLoaded && roadsLoaded());
  }, [usesRoadTimes, isOnline, trip, roadsLoaded]);

  return useMemo(
    () => ({
      held: items.filter((item) => item.isHeld).map((item) => item.id),
      lastRideHome,
      ...(usesRoadTimes && trip ? { lookup: roadLookup(trip.ride) } : {}),
      roadsVersion,
    }),
    [items, lastRideHome, usesRoadTimes, trip, roadsVersion],
  );
}

export interface OpenTrip {
  trip: Trip;
  context: Context;
  /** Null while a start or a place is still missing. */
  result: PlanResult | null;
  stop: (id: string) => TripStop;
}

/** The trip named in the address, with its plan. Null when it was deleted. */
export function useTrip(): OpenTrip | null {
  const { id } = useLocalSearchParams<{ id: string }>();
  const trip = useApp((state) => state.trips.find((other) => other.id === id));
  const context = useContext(trip);
  const result = useMemo(() => (trip ? solveTrip(trip, context) : null), [trip, context]);
  return useMemo(() => {
    if (!trip) return null;
    const stop = (stopId: string): TripStop => {
      const found = trip.stops.find((other) => other.id === stopId);
      if (!found) throw new Error(`Unknown stop ${stopId}`);
      return found;
    };
    return { trip, context, result, stop };
  }, [trip, context, result]);
}

export type Accuracy = 'checking' | 'roads' | 'commute' | 'offline' | 'estimate';

/**
 * Brings a planned trip up to date from the internet, once per visit and again
 * when the connection returns. Tells the screen how good its times are.
 */
export function useOnlineDetails({ trip }: OpenTrip): Accuracy {
  const isOnline = useOnline();
  const saveTrip = useApp((state) => state.saveTrip);
  const [isChecking, setChecking] = useState(false);
  const latest = useRef(trip);
  useEffect(() => {
    latest.current = trip;
  }, [trip]);

  useEffect(() => {
    if (!isOnline || latest.current.status !== 'planned') return;
    let isCurrent = true;
    const asked = latest.current;
    setChecking(true);
    refreshStops(asked)
      .then((stops) => {
        // Skip the update if the user changed the stops meanwhile.
        if (isCurrent && stops && latest.current.stops === asked.stops) {
          saveTrip({ ...latest.current, stops });
        }
      })
      .catch(() => undefined)
      .finally(() => isCurrent && setChecking(false));
    return () => {
      isCurrent = false;
    };
  }, [isOnline, trip.id, saveTrip]);

  if (!isOnline) return 'offline';
  if (isChecking) return 'checking';
  if (trip.ride.type === 'commute') return 'commute';
  return hasRoads(pointsOf(trip), trip.ride) ? 'roads' : 'estimate';
}

export function goBack(): void {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}
