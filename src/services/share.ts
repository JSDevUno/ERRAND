import { z } from 'zod';

import { type Trip, tripStopSchema } from '@/trip/model';

/**
 * A shared trip travels inside the link itself, so no server ever stores it.
 * Links come from other people: everything in them is checked before use.
 */
export const LINK_PREFIX = 'lakad://import?d=';
const MAX_LINK_LENGTH = 12_000;

const sharedStopSchema = tripStopSchema.omit({
  id: true,
  notBefore: true,
  checkedOn: true,
  isUnbooked: true,
});
const sharedTripSchema = z.object({
  v: z.literal(1),
  name: z.string().trim().min(1).max(60),
  returnBy: z.number().int().min(0).max(1440),
  departAt: z.number().int().min(0).max(1440),
  start: tripStopSchema.shape.place,
  ride: z.enum(['commute', 'motor', 'car']).nullable(),
  stops: z.array(sharedStopSchema).min(1).max(20),
  /** Names of items that only the sender has. */
  items: z.record(z.string().max(64), z.string().trim().min(1).max(40)).default({}),
});
export type SharedTrip = z.infer<typeof sharedTripSchema>;

export interface ShareOptions {
  includesCosts: boolean;
  includesStart: boolean;
  includesRide: boolean;
}

export function toLink(
  trip: Trip,
  options: ShareOptions,
  ownItems: readonly { id: string; name: string | null }[] = [],
): string {
  const used = new Set(trip.stops.flatMap((stop) => [...stop.needs, ...stop.gives]));
  const shared: SharedTrip = {
    v: 1,
    name: trip.name,
    departAt: trip.departAt,
    returnBy: trip.returnBy,
    start: options.includesStart ? trip.start : null,
    // The kind of ride only. Engine size and plate digit stay on this phone.
    ride: options.includesRide ? trip.ride.type : null,
    stops: trip.stops.map((stop) => {
      const {
        id: _id,
        notBefore: _notBefore,
        checkedOn: _checkedOn,
        isUnbooked: _,
        ...rest
      } = stop;
      return options.includesCosts ? rest : { ...rest, cost: 0, isPriced: false };
    }),
    items: Object.fromEntries(
      ownItems.flatMap(({ id, name }) => (name && used.has(id) ? [[id, name]] : [])),
    ),
  };
  return LINK_PREFIX + encodeURIComponent(JSON.stringify(shared));
}

/** Reads the `d` value of a shared link. Returns null for anything unexpected. */
export function fromLinkData(data: string): SharedTrip | null {
  if (data.length > MAX_LINK_LENGTH) return null;
  try {
    const result = sharedTripSchema.safeParse(JSON.parse(data));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}
