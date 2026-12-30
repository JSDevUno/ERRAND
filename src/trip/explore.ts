import { distanceKm, type LatLng } from '@/engine';
import { normalise } from '@/language/reader';
import { kindOf } from '@/rules/rules';
import type { Interest, Rules } from '@/rules/schema';
import { parseOpeningHours } from '@/services/openingHours';
import type { TripStop } from './model';
import { createStop, type Defaults } from './trip';

/** A region, province, city, town, island, or neighbourhood on the map. */
export interface Area {
  id: string;
  name: string;
  otherNames: readonly string[];
  type: string;
  /** Province or region it is in. Empty when not known. */
  inside: string;
  at: LatLng;
  /** Yearly readers of its encyclopedia page. Only used to put areas in order. */
  readers: number;
  /** How many places are listed for it. */
  count: number;
}

/** Somewhere to visit. Lists arrive with the best known places first. */
export interface Sight {
  name: string;
  interest: string;
  at: LatLng;
  /** 0 when it has no encyclopedia page. */
  readers: number;
  hours: string;
  phone: string;
}

export interface AreaList {
  places: readonly Sight[];
  /** Just outside the area. */
  near: readonly Sight[];
}

const compact = (name: string): string => normalise(name).replace(/[^a-z0-9]/g, '');

export interface FoundAreas {
  areas: readonly Area[];
  /** Areas with almost the same spelling, offered when nothing matches. */
  similar: readonly Area[];
}

const MAX_SIMILAR = 4;

/** Finds an area by name. Several can share one name, so the user may have to choose. */
export function findAreas(query: string, areas: readonly Area[]): FoundAreas {
  const wanted = compact(query);
  if (wanted.length < 3) return { areas: [], similar: [] };
  const namesOf = (area: Area): string[] =>
    [area.name, ...area.otherNames].map(compact).filter(Boolean);
  const named = areas.map((area) => ({ area, names: namesOf(area) }));
  const matching = (text: string) =>
    named
      .filter(({ area, names }) =>
        names.some((name) => name === text || name + compact(area.inside) === text),
      )
      .map(({ area }) => area)
      .sort((a, b) => b.readers - a.readers || b.count - a.count);

  const exact = matching(wanted);
  if (exact.length > 0) return { areas: exact, similar: [] };
  // "Tagaytay City" has the name in it. The longest name is the one that was meant.
  const words = normalise(query)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  for (let length = words.length - 1; length > 0; length -= 1) {
    for (let from = 0; from + length <= words.length; from += 1) {
      const part = words.slice(from, from + length).join('');
      const found = part.length > 3 ? matching(part) : [];
      if (found.length > 0) return { areas: found, similar: [] };
    }
  }

  const allowed = wanted.length < 6 ? 1 : 2;
  const similar = named
    .map(({ area, names }) => ({
      area,
      typos: Math.min(...names.map((name) => typosBetween(name, wanted, allowed))),
    }))
    .filter(({ typos }) => typos <= allowed)
    .sort((a, b) => a.typos - b.typos || b.area.readers - a.area.readers)
    .slice(0, MAX_SIMILAR)
    .map(({ area }) => area);
  return { areas: [], similar };
}

/** Letters to add, remove, or change to turn one word into the other. */
function typosBetween(a: string, b: string, limit: number): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const change = (row[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1);
      next.push(Math.min(change, (row[j] ?? 0) + 1, (next[j - 1] ?? 0) + 1));
    }
    row = next;
  }
  return row[b.length] ?? limit + 1;
}

/** Interests that have at least one place in this list, in the order of the rules. */
export function interestsIn(list: AreaList, interests: readonly Interest[]): Interest[] {
  const found = new Set([...list.places, ...list.near].map((sight) => sight.interest));
  return interests.filter(({ id }) => found.has(id));
}

/**
 * Places that fit what the user likes. With no choice, usual sights and anything
 * well known. Several likes take turns, so one does not push the others down.
 */
export function sightsFor(
  sights: readonly Sight[],
  liked: readonly string[],
  interests: readonly Interest[],
): Sight[] {
  const isUsual = new Set(interests.filter((other) => other.isUsual).map(({ id }) => id));
  const known = new Set(interests.map(({ id }) => id));
  const fitting = sights.filter(({ interest, readers }) => {
    // A newer list can have an interest these rules do not describe yet.
    if (!known.has(interest)) return false;
    return liked.length > 0 ? liked.includes(interest) : isUsual.has(interest) || readers > 0;
  });
  if (liked.length < 2) return fitting;
  const turns = new Map<string, number>();
  return fitting
    .map((sight) => {
      const turn = turns.get(sight.interest) ?? 0;
      turns.set(sight.interest, turn + 1);
      return { sight, turn };
    })
    .sort((a, b) => a.turn - b.turn)
    .map(({ sight }) => sight);
}

/** Places with these words in their name. All of them when there are no words. */
export function named(sights: readonly Sight[], words: string): Sight[] {
  const wanted = normalise(words)
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map(compact);
  return sights.filter(({ name }) => {
    const whole = compact(name);
    return wanted.every((word) => whole.includes(word));
  });
}

export const kmFrom = (from: LatLng, sight: Sight): number => distanceKm(from, sight.at);

export const sightKey = ({ name, at }: Sight): string => `${name}|${at.lat}|${at.lng}`;

/** Turns a chosen place into a stop. Hours stay "usual" when the map does not list them. */
export function stopFromSight(
  sight: Sight,
  defaults: Pick<Defaults, 'language' | 'start' | 'used' | 'newId'> & { rules: Rules },
): TripStop {
  const { rules } = defaults;
  const interest = rules.explore.interests.find(({ id }) => id === sight.interest);
  const kind = kindOf(rules, interest?.kind ?? '');
  const hours = parseOpeningHours(sight.hours);
  return createStop(kind.id, defaults, {
    name: sight.name.slice(0, 60).trim(),
    place: { name: sight.name, at: sight.at },
    isNearby: false,
    duration: interest?.minutes ?? kind.minutes,
    phone: sight.phone || null,
    ...(hours
      ? { hours, hoursFrom: 'map' }
      : { hours: kind.hours.map((day) => day && { ...day }) }),
  });
}
