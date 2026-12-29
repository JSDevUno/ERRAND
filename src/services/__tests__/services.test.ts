import { readErrands } from '@/language/reader';
import { AREAS } from '@/trip/places';
import { createTrip } from '@/trip/trip';
import { directionsUrl } from '../googleMaps';
import { parseOpeningHours } from '../openingHours';
import { searchPlaces } from '../placeSearch';
import { refreshStops } from '../refresh';
import { clearRoads, loadRoads, roadLookup } from '../roads';
import { fromLinkData, LINK_PREFIX, toLink } from '../share';

let nextId = 0;
const trip = {
  ...createTrip(readErrands('DFA ng 2 PM, tapos kain'), {
    language: 'fil',
    today: '2027-01-05',
    now: 0,
    start: AREAS[0]!,
    ride: { type: 'motor', cc: 155 },
    held: [],
    learned: {},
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

  it('rejects links that are broken, too long, or tampered with', () => {
    expect(fromLinkData('{oops')).toBeNull();
    expect(fromLinkData('x'.repeat(20_000))).toBeNull();
    expect(fromLinkData(JSON.stringify({ v: 1, name: 'x', stops: [{ cost: -5 }] }))).toBeNull();
  });
});

describe('Google Maps links', () => {
  const at = { lat: 14.5, lng: 121 };
  it('keeps small motorcycles off expressways', () => {
    expect(directionsUrl(at, { type: 'motor', cc: 155 })).toContain('two-wheeler&avoid=highways');
    expect(directionsUrl(at, { type: 'motor', cc: 650 })).not.toContain('avoid');
  });
  it('uses transit for commuters', () => {
    expect(directionsUrl('ATM & bangko', { type: 'commute' })).toContain(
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
    expect(await loadRoads(points, ride, fetcher)).toBe(true);
    expect(roadLookup(ride)(points[0]!, points[1]!)?.moving).toBe(25);
    expect(JSON.stringify(fetcher.mock.calls)).toContain('motor_scooter');
    await loadRoads(points, ride, fetcher);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('falls back quietly when the server fails', async () => {
    expect(await loadRoads(points, ride, reply({}, false))).toBe(false);
    expect(await loadRoads(points, ride, reply({ nonsense: true }))).toBe(false);
    const offline = jest.fn(async () => Promise.reject(new Error('offline')));
    expect(await loadRoads(points, ride, offline)).toBe(false);
    expect(roadLookup(ride)(points[0]!, points[1]!)).toBeNull();
  });

  it('never asks for commuters', async () => {
    const fetcher = reply({});
    expect(await loadRoads(points, { type: 'commute' }, fetcher)).toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
  });
});

describe('refreshing places online', () => {
  const place = trip.stops[0]!.place!;
  const week = Array(7).fill({ open: 540, close: 960 });
  const found = { name: 'x', at: { ...place.at }, hours: week, phone: '0281234567' };

  it('uses real hours and phone for the same place', async () => {
    const stops = await refreshStops(trip, async () => [found]);
    expect(stops?.[0]).toMatchObject({ hours: week, hoursFrom: 'map', phone: '0281234567' });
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
      reply([
        {
          display_name: 'SM Megamall, EDSA, Mandaluyong, 1550',
          lat: '14.58',
          lon: '121.05',
          extratags: { opening_hours: 'Mo-Su 10:00-22:00', phone: '+63 2 8633 1234' },
        },
      ]),
    );
    expect(found).toEqual([
      {
        name: 'SM Megamall, EDSA, Mandaluyong',
        at: { lat: 14.58, lng: 121.05 },
        hours: Array(7).fill({ open: 600, close: 1320 }),
        phone: '+63286331234',
      },
    ]);
  });
  it('does not search for one or two letters', async () => {
    const fetcher = reply([]);
    expect(await searchPlaces('sm', fetcher)).toEqual([]);
    expect(fetcher).not.toHaveBeenCalled();
  });
});
