import { bundledRules as RULES, kindOf } from '@/rules/rules';
import { canSearchKind, searchAreas, searchKind } from '../kindSearch';
import { detailsOf } from '../placeSearch';

const BAGUIO = { lat: 16.4119, lng: 120.5933 };
const coffee = kindOf(RULES, 'coffee');
const place = (id: number, name: string | undefined, lat: number, more: object = {}) => ({
  geometry: { coordinates: [120.5933, lat] },
  properties: { osm_type: 'N', osm_id: id, name, countrycode: 'PH', ...more },
});
/** Answers each request in turn and keeps what was asked. */
function server(...answers: object[][]) {
  const asked: URL[] = [];
  const fetcher = (async (url: string) => {
    asked.push(new URL(url));
    return { ok: true, json: async () => ({ features: answers[asked.length - 1] ?? [] }) };
  }) as unknown as typeof fetch;
  return { asked, fetcher };
}

describe('places of one kind', () => {
  it('lists everything of the kind around a point, closest first', async () => {
    const { asked, fetcher } = server([
      place(1, 'Far Café', 16.45, { city: 'Baguio' }),
      place(2, 'Near Café', 16.413, { street: 'Session Road', city: 'Baguio' }),
      place(2, 'Near Café', 16.413),
      place(3, undefined, 16.412),
      place(4, 'Elsewhere', 16.412, { countrycode: 'MY' }),
    ]);
    const found = await searchKind(coffee, BAGUIO, ' ', fetcher);
    expect(found.map(({ name, where }) => [name, where])).toEqual([
      ['Near Café', ''],
      ['Far Café', 'Baguio'],
    ]);
    expect(asked[0]!.pathname).toBe('/reverse');
    expect(asked[0]!.searchParams.getAll('osm_tag')).toEqual(['amenity:cafe']);
  });

  it('searches a name inside the category', async () => {
    const { asked, fetcher } = server([place(1, 'Starbucks', 16.413)]);
    const found = await searchKind(coffee, BAGUIO, 'starbucks', fetcher);
    expect(found).toHaveLength(1);
    expect(asked).toHaveLength(1);
    expect(asked[0]!.pathname).toBe('/api');
    expect(asked[0]!.searchParams.get('q')).toBe('starbucks');
    expect(asked[0]!.searchParams.getAll('osm_tag')).toEqual(['amenity:cafe']);
  });

  it('looks outside the category when the map filed the place elsewhere', async () => {
    const { asked, fetcher } = server([], [place(1, 'Kapihan & Co', 16.413)]);
    expect(await searchKind(coffee, BAGUIO, 'kapihan & co', fetcher)).toHaveLength(1);
    expect(asked[1]!.searchParams.has('osm_tag')).toBe(false);
    expect(asked[1]!.searchParams.get('q')).toBe('kapihan & co');
  });

  it('finds offices by their own name', async () => {
    const { asked, fetcher } = server([place(1, 'SSS', 16.413)]);
    await searchKind(kindOf(RULES, 'sss'), BAGUIO, '', fetcher);
    expect(asked[0]!.pathname).toBe('/api');
    expect(asked[0]!.searchParams.get('q')).toBe('SSS');
  });

  it('leaves out names that only look like the office', async () => {
    const { fetcher } = server([
      place(1, "D'Farm", 16.412),
      place(2, 'D Familycare Dialysis Center', 16.413),
      place(3, 'Department of Foreign Affairs - North East', 16.43),
      place(4, 'DFA NCR-Northeast', 16.42),
    ]);
    const found = await searchKind(kindOf(RULES, 'dfa'), BAGUIO, '', fetcher);
    expect(found.map(({ mapId }) => mapId)).toEqual(['N4', 'N3']);
  });

  it('puts the right name before a closer one that only looks alike', async () => {
    const { fetcher } = server([place(1, 'Star Cup', 16.412), place(2, 'Starbucks', 16.42)]);
    const found = await searchKind(coffee, BAGUIO, 'starbucks', fetcher);
    expect(found.map(({ name }) => name)).toEqual(['Starbucks', 'Star Cup']);
  });

  it('is not offered for kinds that are not on a map', () => {
    expect(canSearchKind(coffee)).toBe(true);
    expect(canSearchKind(kindOf(RULES, 'dfa'))).toBe(true);
    for (const kind of ['friend', 'work', 'other']) {
      expect(canSearchKind(kindOf(RULES, kind))).toBe(false);
    }
  });

  it('fails loudly, so the screen can say there is no internet', async () => {
    const down = (async () => ({ ok: false, status: 503 })) as unknown as typeof fetch;
    await expect(searchKind(coffee, BAGUIO, '', down)).rejects.toThrow('503');
  });
});

describe('areas and details', () => {
  it('names each area once, with where it is', async () => {
    const { asked, fetcher } = server([
      place(1, 'San Jose', 13.8, { county: 'Batangas' }),
      place(2, 'San Jose', 12.3, { state: 'Mimaropa' }),
      place(3, 'San Jose', 13.81, { county: 'Batangas' }),
    ]);
    const found = await searchAreas('San Jose', fetcher);
    expect(found.map(({ name }) => name)).toEqual(['San Jose, Batangas', 'San Jose, Mimaropa']);
    expect(asked[0]!.searchParams.getAll('layer')).not.toContain('house');
    expect(await searchAreas('sa', fetcher)).toEqual([]);
  });

  it('reads the hours of the chosen place', async () => {
    const answer = (list: object[]) =>
      (async () => ({ ok: true, json: async () => list })) as unknown as typeof fetch;
    const listed = {
      display_name: 'Mercury Drug',
      lat: 14.6,
      lon: 121,
      extratags: { opening_hours: 'Mo-Su 07:00-23:00' },
    };
    expect((await detailsOf('W794937022', answer([listed]))).hours).toHaveLength(7);
    expect(await detailsOf('N1', answer([]))).toEqual({ hours: null, phone: null });
  });
});

// Last, because it moves the clock ahead for the server that allows one request a second.
describe('a server that never answers', () => {
  it('asks the second server when the first never answers', async () => {
    jest.useFakeTimers();
    const asked: string[] = [];
    const fetcher = ((url: string, { signal }: RequestInit) => {
      asked.push(new URL(url).host);
      if (url.includes('photon')) {
        return new Promise((_, fail) =>
          signal?.addEventListener('abort', () => fail(new Error('stopped'))),
        );
      }
      const shop = { osm_type: 'node', lat: '16.42', lon: '120.59', extratags: {} };
      const list = [
        { ...shop, osm_id: 7, display_name: 'Far Café, Leonard Wood Road, Baguio', lat: '16.45' },
        { ...shop, osm_id: 8, display_name: 'Near Café, Session Road, Baguio, Benguet' },
      ];
      return Promise.resolve({ ok: true, json: async () => list });
    }) as unknown as typeof fetch;
    const search = searchKind(coffee, BAGUIO, '', fetcher);
    await jest.advanceTimersByTimeAsync(8000);
    jest.useRealTimers();
    expect(await search).toMatchObject([
      { mapId: 'N8', name: 'Near Café', where: 'Session Road, Baguio' },
      { mapId: 'N7', name: 'Far Café' },
    ]);
    expect(asked).toEqual(['photon.komoot.io', 'nominatim.openstreetmap.org']);
  });
});
