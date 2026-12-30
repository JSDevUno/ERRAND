import { readSentence } from '@testing/readSentence';
import { bundledRules, combineRules, NO_VALUES } from '@/rules/rules';
import { areasIn } from '@/trip/places';
import { createTrip } from '@/trip/trip';
import { directionsUrl } from '../googleMaps';
import { parseOpeningHours } from '../openingHours';
import { searchPlaces } from '../placeSearch';
import { refreshStops } from '../refresh';
import { clearRoads, loadRoads, roadLookup } from '../roads';
import { checkRules } from '../rulesUpdate';
import { fromLinkData, LINK_PREFIX, toLink } from '../share';

const RULES = combineRules(bundledRules, NO_VALUES);
const AREAS = areasIn(RULES);
let nextId = 0;
const trip = {
  ...createTrip(readSentence('DFA ng 2 PM, tapos kain', RULES), {
    rules: RULES,
    language: 'fil',
    today: '2027-01-05',
    now: 0,
    start: AREAS[0]!,
    ride: { type: 'motor', cc: 155 },
    held: [],
    used: [],
    newId: () => `id-${(nextId += 1)}`,
  }),
};
const reply = (body: unknown, ok = true) =>
  jest.fn(async () => ({ ok, status: ok ? 200 : 500, json: async () => body }) as Response);

describe('sharing', () => {
  const read = (link: string) => fromLinkData(decodeURIComponent(link.slice(LINK_PREFIX.length)));

  it('round-trips a trip and hides the start, engine size, and costs by default', () => {
    const link = toLink(trip, { includesCosts: false, includesStart: false, includesRide: true });
    const shared = read(link);
    expect(shared?.stops).toHaveLength(trip.stops.length);
    expect(shared).toMatchObject({ start: null, ride: 'motor' });
    expect(link).not.toContain('155');
    expect(link).not.toContain('Cubao');
  });

  it('names items that only the sender has', () => {
    const own = { ...trip, stops: [{ ...trip.stops[0]!, needs: ['x-1'] }] };
    const options = { includesCosts: false, includesStart: false, includesRide: false };
    const link = toLink(own, options, [
      { id: 'x-1', name: 'Marriage contract' },
      { id: 'x-2', name: 'Private thing' },
    ]);
    expect(read(link)?.items).toEqual({ 'x-1': 'Marriage contract' });
  });

  it('rejects links that are broken, too long, or tampered with', () => {
    expect(fromLinkData('{oops')).toBeNull();
    expect(fromLinkData('x'.repeat(20_000))).toBeNull();
    expect(fromLinkData(JSON.stringify({ v: 1, name: 'x', stops: [{ cost: -5 }] }))).toBeNull();
  });
});

describe('Google Maps links', () => {
  const at = { lat: 14.5, lng: 121 };
  it('keeps small motorcycles off expressways', () => {
    expect(directionsUrl(at, { type: 'motor', cc: 155 }, RULES)).toContain(
      'two-wheeler&avoid=highways',
    );
    expect(directionsUrl(at, { type: 'motor', cc: 650 }, RULES)).not.toContain('avoid');
  });
  it('uses transit for commuters', () => {
    expect(directionsUrl('ATM & bangko', { type: 'commute' }, RULES)).toContain(
      'destination=ATM%20%26%20bangko&travelmode=transit',
    );
  });
});

describe('road times', () => {
  const points = [AREAS[0]!.at, AREAS[4]!.at];
  const ride = { type: 'motor', cc: 155 } as const;
  beforeEach(clearRoads);

  it('replaces the estimated driving time', async () => {
    const cell = { time: 1500, distance: 9 };
    const fetcher = reply({
      sources_to_targets: [
        [cell, cell],
        [cell, cell],
      ],
    });
    expect(await loadRoads(points, ride, RULES, fetcher)).toBe(true);
    expect(roadLookup(ride, RULES)(points[0]!, points[1]!)).toBe(25);
    expect(JSON.stringify(fetcher.mock.calls)).toContain('motor_scooter');
    await loadRoads(points, ride, RULES, fetcher);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('falls back quietly when the server fails', async () => {
    expect(await loadRoads(points, ride, RULES, reply({}, false))).toBe(false);
    expect(await loadRoads(points, ride, RULES, reply({ nonsense: true }))).toBe(false);
    const offline = jest.fn(async () => Promise.reject(new Error('offline')));
    expect(await loadRoads(points, ride, RULES, offline)).toBe(false);
    expect(roadLookup(ride, RULES)(points[0]!, points[1]!)).toBeNull();
  });

  it('never asks for commuters', async () => {
    const fetcher = reply({});
    expect(await loadRoads(points, { type: 'commute' }, RULES, fetcher)).toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
  });
});

describe('refreshing places online', () => {
  const place = trip.stops[0]!.place!;
  const week = Array(7).fill({ open: 540, close: 960 });
  const found = { mapId: 'N1', name: 'x', at: { ...place.at }, hours: week, phone: '0281234567' };

  it('uses real hours and phone for the same place', async () => {
    const stops = await refreshStops(trip, async () => [found]);
    expect(stops?.[0]).toMatchObject({ hours: week, hoursFrom: 'map', phone: '0281234567' });
  });
  it('does not take the hours of another branch nearby', async () => {
    const other = { ...found, at: { lat: place.at.lat + 0.005, lng: place.at.lng } };
    const same = { ...found, hours: null, phone: null };
    const stops = await refreshStops(trip, async () => [other, same]);
    expect(stops?.[0]).toMatchObject({ hoursFrom: 'usual', phone: null });
  });
  it('ignores a place with the same name far away', async () => {
    const far = { ...found, at: { lat: 7, lng: 125 } };
    expect(await refreshStops(trip, async () => [far])).toBeNull();
  });
  it('never replaces hours the user entered', async () => {
    const mine = { ...trip, stops: trip.stops.map((s) => ({ ...s, hoursFrom: 'user' as const })) };
    const search = jest.fn(async () => [found]);
    expect(await refreshStops(mine, search)).toBeNull();
    expect(search).not.toHaveBeenCalled();
  });
});

describe('opening hours', () => {
  const day = (open: number, close: number) => ({ open: open * 60, close: close * 60 });
  it.each([
    ['Mo-Fr 08:00-17:00', [null, ...Array(5).fill(day(8, 17)), null]],
    ['Mo-Fr 08:00-17:00; Sa 09:00-12:00; PH off', [null, ...Array(5).fill(day(8, 17)), day(9, 12)]],
    ['10:00-21:00', Array(7).fill(day(10, 21))],
    ['24/7', Array(7).fill(day(0, 24))],
    ['Sa-Su 18:00-02:00', [day(18, 24), null, null, null, null, null, day(18, 24)]],
  ])('reads %s', (text, expected) => {
    expect(parseOpeningHours(text)).toEqual(expected);
  });
  it.each([
    '',
    'sunrise-sunset',
    'Mo-Fr 08:00-12:00,13:00-17:00',
    'by appointment',
    'Jan-Mar 08:00-10:00',
  ])('does not guess at "%s"', (text) => expect(parseOpeningHours(text)).toBeNull());
});

describe('place search', () => {
  it('returns short names with coordinates', async () => {
    const found = await searchPlaces(
      'megamall',
      null,
      reply([
        {
          display_name: 'SM Megamall, EDSA, Mandaluyong, 1550',
          osm_type: 'way',
          osm_id: 5,
          lat: '14.58',
          lon: '121.05',
          extratags: { opening_hours: 'Mo-Su 10:00-22:00', phone: '+63 2 8633 1234' },
        },
      ]),
    );
    expect(found).toEqual([
      {
        mapId: 'W5',
        name: 'SM Megamall, EDSA, Mandaluyong',
        at: { lat: 14.58, lng: 121.05 },
        hours: Array(7).fill({ open: 600, close: 1320 }),
        phone: '+63286331234',
      },
    ]);
  });
  it('lists places near the start first, then the rest of the country', async () => {
    const place = (name: string, lat: number) => ({ display_name: name, lat, lon: 121 });
    const manila = place('Luneta, Manila', 14.58);
    const fetcher = jest.fn(async (url: string) => {
      const isNear = url.includes('bounded=1&viewbox=120.5000,14.1000,121.5000,15.1000');
      return {
        ok: true,
        json: async () => (isNear ? [manila] : [place('Luneta, Leyte', 10.8), manila]),
      } as Response;
    });
    const found = await searchPlaces('Luneta', { lat: 14.6, lng: 121 }, fetcher as never);
    expect(found.map(({ name }) => name)).toEqual(['Luneta, Manila', 'Luneta, Leyte']);
  });
  it('does not search for one or two letters', async () => {
    const fetcher = reply([]);
    expect(await searchPlaces('sm', null, fetcher)).toEqual([]);
    expect(fetcher).not.toHaveBeenCalled();
  });
});

describe('rules update', () => {
  const file = (change: object) => {
    // The bundled file as text, the way GitHub serves it.
    const text = JSON.stringify({ ...jest.requireActual('../../../rules.json'), ...change });
    return jest.fn(async () => ({ ok: true, text: async () => text }) as Response);
  };
  const next = bundledRules.revision + 1;

  it('takes newer rules', async () => {
    const update = await checkRules(bundledRules, file({ revision: next }));
    expect(update).toMatchObject({ state: 'newer', rules: { revision: next } });
  });
  it('ignores the same or older rules', async () => {
    expect(await checkRules(bundledRules, file({}))).toEqual({ state: 'current' });
  });
  it.each([
    ['a missing section', { revision: next, kinds: undefined }],
    ['a wrong format', { revision: next, format: '2' }],
    ['a kind that needs an unknown item', { revision: next, items: [] }],
  ])('refuses %s', async (_, change) => {
    expect(await checkRules(bundledRules, file(change))).toEqual({ state: 'damaged' });
  });
  it('keeps working when GitHub cannot be reached', async () => {
    const offline = jest.fn(async () => Promise.reject(new Error('offline')));
    expect(await checkRules(bundledRules, offline)).toEqual({ state: 'offline' });
  });
});
