import json from '../../../rules.json';
import {
  type Area,
  type Box,
  type Feature,
  filtersFor,
  isInside,
  listFor,
  otherNamesOf,
  parentOf,
  sharedPages,
  simplify,
  type Tags,
  toPlaces,
  withPages,
} from '../list.ts';

const RULES = json.explore;
/** The few categories these tests use, as OpenStreetMap publishes them. */
const PRESETS = Object.fromEntries(
  [
    ...RULES.interests.flatMap(({ presets, ifKnown }) => [...presets, ...ifKnown]),
    ...RULES.never,
  ].map((id) => {
    const [key = '', value = '*'] = id.split('/');
    return [id, { tags: { [key]: value } }];
  }),
);
const at = (lat: number, lng: number, size = 0): Box => ({
  south: lat - size,
  north: lat + size,
  west: lng - size,
  east: lng + size,
});
let nextId = 0;
const feature = (tags: Tags, box = at(14, 121)): Feature => ({
  id: `n${(nextId += 1)}`,
  tags: { name: `Place ${nextId}`, ...tags },
  box,
});
const placesOf = (features: Feature[], readers: Record<string, number> = {}) =>
  toPlaces(features, new Map(Object.entries(readers)), RULES, PRESETS);
const area = (change: Partial<Area> = {}): Area => ({
  id: 'r1',
  name: 'Town',
  otherNames: [],
  type: 'town',
  readers: 0,
  lat: 14,
  lng: 121,
  box: at(14, 121, 0.1),
  border: null,
  inside: '',
  ...change,
});
const square = (lat: number, lng: number, half: number) => [
  [
    { lat: lat - half, lng: lng - half },
    { lat: lat - half, lng: lng + half },
    { lat: lat + half, lng: lng + half },
  ],
  [
    { lat: lat + half, lng: lng + half },
    { lat: lat + half, lng: lng - half },
    { lat: lat - half, lng: lng - half },
  ],
];

describe('categories', () => {
  it('asks the map for every category in the rules', () => {
    const filters = filtersFor(RULES, PRESETS);
    expect(filters).toContain('["natural"="beach"]');
    expect(filters).toContain('["natural"="peak"]["wikidata"]');
    expect(filters).toContain('["historic"]["wikipedia"]');
  });

  it('stops when the rules name a category that does not exist', () => {
    const interests = [{ id: 'x', isUsual: true, presets: ['made/up'], ifKnown: [] }];
    expect(() => filtersFor({ ...RULES, interests }, PRESETS)).toThrow('made/up');
  });

  it('gives each place one interest', () => {
    const [beach, park, restaurant] = placesOf([
      feature({ natural: 'beach' }),
      feature({ leisure: 'park', tourism: 'attraction' }),
      feature({ amenity: 'restaurant', historic: 'building' }),
    ]);
    expect([beach, park, restaurant].map((place) => place?.interest)).toEqual([
      'dagat',
      'parke',
      'kainan',
    ]);
  });
});

describe('places', () => {
  it('leaves out active volcanoes and hills nobody wrote about', () => {
    expect(
      placesOf([
        feature({ natural: 'volcano', wikidata: 'Q1' }),
        feature({ natural: 'peak' }),
        feature({ natural: 'peak', wikidata: 'Q2' }),
      ]),
    ).toHaveLength(1);
  });

  it('keeps the page of a sight inside a wide protected area', () => {
    const features = [
      feature({ tourism: 'attraction', wikidata: 'Q6' }),
      feature({ leisure: 'nature_reserve', wikidata: 'Q6' }, at(14.1, 121, 0.3)),
    ];
    expect(placesOf(features, { Q6: 800 }).map((place) => place.readers)).toEqual([800]);
  });

  it('links a famous place to its page by name', () => {
    const page = { id: 'Q4', name: 'Chocolate Hills', lat: 14.02, lng: 121 };
    const features = [
      feature({ tourism: 'attraction', name: 'Chocolate Hills' }),
      feature({ tourism: 'attraction', name: 'Chocolate Hills' }, at(16, 121)),
      feature({ amenity: 'restaurant', name: 'Chocolate Hills' }, at(14.02, 121)),
      feature({ tourism: 'attraction', name: 'Chocolate Hills Park' }),
    ];
    const linked = withPages(features, [page], RULES, PRESETS);
    expect(linked.map(({ tags }) => tags.wikidata ?? null)).toEqual(['Q4', null, null, null]);
    const wide = feature({ leisure: 'nature_reserve', wikidata: 'Q4' }, at(14, 121, 0.4));
    expect(withPages([wide, ...features], [page], RULES, PRESETS)[1]?.tags.wikidata).toBe('Q4');
    const taken = [feature({ tourism: 'attraction', wikidata: 'Q4' }), ...features];
    expect(withPages(taken, [page], RULES, PRESETS)).toEqual(taken);
  });

  it('lists nothing on top of an active volcano', () => {
    const features = [
      feature({ natural: 'beach' }),
      feature({ tourism: 'attraction', natural: 'volcano' }, at(15, 121)),
      feature({ natural: 'beach' }, at(14.1, 121)),
    ];
    const places = toPlaces(features, new Map(), RULES, PRESETS, [{ lat: 14.01, lng: 121 }]);
    expect(places.map(({ lat }) => lat)).toEqual([14.1]);
  });

  it('leaves out places nobody can visit', () => {
    expect(
      placesOf([
        feature({ leisure: 'park', access: 'private' }),
        feature({ leisure: 'park', disused: 'yes' }),
        feature({ leisure: 'park', name: '' }),
        feature({ leisure: 'nature_reserve' }, at(14, 121, 0.5)),
        feature({ leisure: 'park', name: 'Open Garden' }),
      ]).map((place) => place.name),
    ).toEqual(['Open Garden']);
  });

  it('does not let a famous brand lift one of its shops', () => {
    const far = at(10, 123);
    const features = [
      feature({ amenity: 'cafe', wikidata: 'Q9' }),
      feature({ amenity: 'cafe', wikidata: 'Q9' }, far),
      feature({ amenity: 'cafe', wikidata: 'Q8', 'brand:wikidata': 'Q8' }),
      feature({ amenity: 'cafe', wikidata: 'Q7' }),
    ];
    expect([...sharedPages(features, RULES.biggestKm)].sort()).toEqual(['Q8', 'Q9']);
    expect(placesOf(features, { Q9: 5e6, Q8: 5e6, Q7: 30 }).map((p) => p.readers)).toEqual([
      0, 0, 0, 30,
    ]);
  });
});

describe('areas', () => {
  it('uses the border, not the box around it', () => {
    const triangle = area({
      box: at(14, 121, 1),
      border: [
        [
          { lat: 13, lng: 120 },
          { lat: 13, lng: 122 },
          { lat: 15, lng: 120 },
          { lat: 13, lng: 120 },
        ],
      ],
    });
    expect(isInside({ lat: 13.2, lng: 120.2 }, triangle)).toBe(true);
    expect(isInside({ lat: 14.8, lng: 121.8 }, triangle)).toBe(false);
    expect(isInside({ lat: 20, lng: 121 }, triangle)).toBe(false);
  });

  it('keeps line ends when making a border smaller', () => {
    const line = Array.from({ length: 50 }, (_, i) => ({ lat: 14, lng: 121 + i / 10_000 }));
    const small = simplify(line, 1);
    expect(small).toEqual([line[0], line.at(-1)]);
  });

  it('names the smallest area around it', () => {
    const region = area({
      id: 'r2',
      name: 'Region',
      box: at(14, 121, 3),
      border: square(14, 121, 3),
    });
    const province = area({
      id: 'r3',
      name: 'Province',
      box: at(14, 121, 1),
      border: square(14, 121, 1),
    });
    expect(parentOf(area(), [region, province])).toBe('Province');
    expect(parentOf(region, [region])).toBe('');
  });

  it('collects other names once', () => {
    expect(otherNamesOf({ name: 'A', short_name: 'B;C', 'name:tl': 'B', 'name:en': 'A' })).toEqual([
      'B',
      'C',
    ]);
    expect(otherNamesOf({ name: 'Cavite City', border_type: 'component_city' })).toEqual([
      'Cavite',
    ]);
    expect(otherNamesOf({ name: 'City of Baguio', border_type: 'city' })).toEqual(['Baguio']);
  });
});

describe('lists', () => {
  const beach = (name: string, box: Box, more: Tags = {}) =>
    feature({ natural: 'beach', name, ...more }, box);

  it('puts the most read first, then the best described, then the nearest', () => {
    const places = placesOf(
      [
        beach('Far', at(14.05, 121)),
        beach('Near', at(14.01, 121)),
        beach('Described', at(14.06, 121), { website: 'https://a.ph' }),
        beach('Famous', at(14.07, 121), { wikidata: 'Q5' }),
      ],
      { Q5: 900 },
    );
    const list = listFor(area(), places, [], RULES);
    expect(list.places.map(([name]) => name)).toEqual(['Famous', 'Described', 'Near', 'Far']);
  });

  it('stays inside the border and lists the rest as near', () => {
    const town = area({ border: square(14, 121, 0.03), box: at(14, 121, 0.03) });
    const places = placesOf([
      beach('In', at(14.01, 121)),
      beach('Out', at(14.05, 121)),
      beach('Away', at(15, 121)),
    ]);
    const list = listFor(town, places, [town], RULES);
    expect(list.places.map(([name]) => name)).toEqual(['In']);
    expect(list.near.map(([name]) => name)).toEqual(['Out']);
  });

  it('gives a town without a border what is nearest to it', () => {
    const other = area({ id: 'n9', lat: 14.1 });
    const places = placesOf([beach('Mine', at(14.02, 121)), beach('Theirs', at(14.09, 121))]);
    expect(listFor(area(), places, [area(), other], RULES).places.map(([name]) => name)).toEqual([
      'Mine',
    ]);
  });

  it('lists a place once and keeps lists short', () => {
    const same = [beach('White Beach', at(14, 121)), beach('White beach', at(14.001, 121))];
    expect(listFor(area(), placesOf(same), [], RULES).places).toHaveLength(1);
    const island = area({ name: 'White Beach' });
    expect(listFor(island, placesOf(same), [], RULES).places).toEqual([]);
    const onePage = ['Church', 'Church Annex'].map((name, i) =>
      feature({ amenity: 'place_of_worship', name, wikidata: 'Q3' }, at(14 + i / 1000, 121)),
    );
    expect(listFor(area(), placesOf(onePage), [], RULES).places).toHaveLength(1);
    const many = Array.from({ length: 200 }, (_, i) => beach(`Beach ${i}`, at(14 + i / 5000, 121)));
    expect(listFor(area(), placesOf(many), [], RULES).places).toHaveLength(RULES.most);
  });
});
