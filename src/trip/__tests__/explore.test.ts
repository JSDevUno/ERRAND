import { bundledRules, combineRules, NO_VALUES } from '@/rules/rules';
import {
  type Area,
  findAreas,
  interestsIn,
  type Sight,
  sightsFor,
  stopFromSight,
} from '../explore';

const RULES = combineRules(bundledRules, NO_VALUES);
const { areaWords, interests } = RULES.explore;
const area = (name: string, inside: string, readers = 0, otherNames: string[] = []): Area => ({
  id: `r${name.length}${readers}`,
  name,
  otherNames,
  type: 'town',
  inside,
  at: { lat: 14, lng: 121 },
  readers,
  count: 5,
});
const AREAS = [
  area('Cavite', 'Calabarzon', 900, ['Kabite']),
  area('Cavite City', 'Cavite', 300),
  area('Tagaytay', 'Cavite', 800),
  area('San Jose', 'Batangas', 20),
  area('San Jose', 'Romblon', 40),
  area('Parañaque', 'Metro Manila', 70),
  area('City of Baguio', 'Benguet', 600),
];
const names = (query: string) =>
  findAreas(query, AREAS, areaWords).areas.map(({ name, inside }) => `${name}, ${inside}`);

describe('finding an area', () => {
  it.each([
    ['tagaytay', ['Tagaytay, Cavite']],
    ['TAGAYTAY CITY', ['Tagaytay, Cavite']],
    ['Tagaytay, Cavite', ['Tagaytay, Cavite']],
    ['Paranaque', ['Parañaque, Metro Manila']],
    ['Baguio', ['City of Baguio, Benguet']],
    ['Kabite', ['Cavite, Calabarzon']],
    ['Cavite City', ['Cavite City, Cavite']],
    ['Cavite', ['Cavite, Calabarzon', 'Cavite City, Cavite']],
    ['San Jose', ['San Jose, Romblon', 'San Jose, Batangas']],
    ['San Jose Batangas', ['San Jose, Batangas']],
    ['zzqq', []],
    ['ab', []],
    ['', []],
  ])('reads "%s"', (query, expected) => expect(names(query)).toEqual(expected));

  it('offers close spellings when nothing matches', () => {
    const { areas, similar } = findAreas('Tagatay', AREAS, areaWords);
    expect(areas).toEqual([]);
    expect(similar.map(({ name }) => name)).toEqual(['Tagaytay']);
    expect(findAreas('Quiapo', AREAS, areaWords).similar).toEqual([]);
  });
});

const usual = interests.find((interest) => interest.isUsual)!;
const unusual = interests.find((interest) => !interest.isUsual)!;
const sight = (change: Partial<Sight> = {}): Sight => ({
  name: 'Somewhere',
  interest: usual.id,
  at: { lat: 14, lng: 121 },
  readers: 0,
  hours: '',
  phone: '',
  ...change,
});

describe('choosing what to show', () => {
  const list = [
    sight({ name: 'Usual' }),
    sight({ name: 'Plain', interest: unusual.id }),
    sight({ name: 'Famous', interest: unusual.id, readers: 10 }),
    sight({ name: 'Newer', interest: 'not-in-these-rules', readers: 99 }),
  ];

  it('shows usual sights and well-known places at first', () => {
    expect(sightsFor(list, [], interests).map(({ name }) => name)).toEqual(['Usual', 'Famous']);
  });

  it('shows only what the user likes', () => {
    const found = sightsFor(list, [unusual.id], interests).map(({ name }) => name);
    expect(found).toEqual(['Plain', 'Famous']);
  });

  it('lets several likes take turns', () => {
    const food = ['A', 'B', 'C'].map((name) => sight({ name, interest: unusual.id }));
    const found = sightsFor([...food, sight({ name: 'D' })], [unusual.id, usual.id], interests);
    expect(found.map(({ name }) => name)).toEqual(['A', 'D', 'B', 'C']);
  });

  it('offers only interests that have places', () => {
    const found = interestsIn({ places: [list[1]!], near: [list[0]!] }, interests);
    expect(found.map(({ id }) => id).sort()).toEqual([usual.id, unusual.id].sort());
  });
});

describe('adding to a trip', () => {
  let count = 0;
  const defaults = {
    rules: RULES,
    language: 'fil' as const,
    start: null,
    used: [],
    newId: () => `s${(count += 1)}`,
  };

  it('uses the hours and phone on the map', () => {
    const stop = stopFromSight(
      sight({ hours: 'Mo-Su 09:00-18:00', phone: '0461234567' }),
      defaults,
    );
    expect(stop).toMatchObject({ hoursFrom: 'map', phone: '0461234567', isNearby: false });
    expect(stop.hours[0]).toEqual({ open: 540, close: 1080 });
  });

  it('says so when the hours are only a guess', () => {
    const stop = stopFromSight(sight({ hours: 'call first' }), defaults);
    expect(stop.hoursFrom).toBe('usual');
    expect(stop.duration).toBe(usual.minutes);
  });

  it('keeps long names and unknown interests from breaking a trip', () => {
    const stop = stopFromSight(sight({ name: 'x'.repeat(90), interest: 'gone' }), defaults);
    expect(stop.name).toHaveLength(60);
    expect(stop.kind).toBe('other');
  });
});
