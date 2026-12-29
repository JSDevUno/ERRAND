import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { readErrands } from '@/language/reader';
import json from '../../../rules.json';
import {
  bundledRules,
  combineRules,
  kindOf,
  type MyKind,
  NO_VALUES,
  paceFrom,
  termsOf,
  parseRules,
} from '../rules';

const mine = (change: Partial<MyKind> & { id: string }): MyKind => ({
  name: null,
  minutes: 45,
  cost: 200,
  hours: Array(7).fill({ open: 480, close: 1020 }),
  isOffice: false,
  isNearby: true,
  needs: [],
  gives: [],
  ...change,
});

describe('combining values', () => {
  it('prefers the user, then real trips, then the file', () => {
    const learnedMinutes = { psa: 130, dfa: 75 };
    const rules = combineRules(bundledRules, {
      ...NO_VALUES,
      learnedMinutes,
      kinds: [mine({ id: 'psa', needs: ['cedula'] })],
    });
    expect(kindOf(rules, 'psa')).toMatchObject({ minutes: 45, cost: 200, needs: ['cedula'] });
    expect(kindOf(rules, 'dfa').minutes).toBe(75);
    expect(kindOf(rules, 'nbi').minutes).toBe(kindOf(bundledRules, 'nbi').minutes);
  });

  it('understands a kind the user added', () => {
    const rules = combineRules(bundledRules, {
      ...NO_VALUES,
      kinds: [mine({ id: 'my-1', name: 'Mananahi' })],
    });
    expect(readErrands('Pupunta sa mananahi ng 3 PM', rules).errands).toEqual([
      { kind: 'my-1', title: null, at: 900, must: true, service: null },
    ]);
  });

  it('treats a kind that no longer exists as a plain stop', () => {
    expect(kindOf(bundledRules, 'my-deleted').id).toBe('other');
  });

  it('limits what one strange week can teach', () => {
    const trips = Array(5).fill({ ride: 'car', source: 'road', ratio: 50 });
    expect(paceFrom(trips).road.car).toBe(3);
  });

  it('treats words from the file as plain text, never as patterns', () => {
    const kinds = bundledRules.kinds.map((kind) =>
      kind.id === 'gym' ? { ...kind, words: ['(a+)+$', 'gym.*'] } : kind,
    );
    const rules = { ...bundledRules, kinds };
    const started = performance.now();
    expect(readErrands(`${'a'.repeat(900)}!`, rules).errands).toEqual([]);
    expect(performance.now() - started).toBeLessThan(500);
  });
});

/** Facts belong in rules.json. This keeps them from returning to the code. */
describe('office details', () => {
  const services = bundledRules.kinds.flatMap((kind) => kind.services);
  it('names an official site for everything marked as checked', () => {
    const checked = services.filter((service) => service.checkedOn !== null);
    expect(checked.length).toBeGreaterThan(8);
    expect(checked.filter((service) => !service.source)).toEqual([]);
  });
  it('refuses links that are not secure', () => {
    const json = jest.requireActual('../../../rules.json');
    const text = JSON.stringify(json).replace('https://www.passport.gov.ph', 'javascript:alert(1)');
    expect(parseRules(text)).toBeNull();
  });
  it('lets values the user taught win over a service', () => {
    const nbi = kindOf(bundledRules, 'nbi');
    expect(termsOf(nbi, null).needs).toEqual(['valid-id']);
    expect(termsOf({ ...nbi, needs: ['cedula'], isMine: true }, null).needs).toEqual(['cedula']);
  });
});

describe('no facts in the code', () => {
  const root = join(__dirname, '..', '..');
  const filesIn = (folder: string): string[] =>
    readdirSync(folder).flatMap((name) => {
      const path = join(folder, name);
      if (name === '__tests__') return [];
      return statSync(path).isDirectory() ? filesIn(path) : /\.tsx?$/.test(name) ? [path] : [];
    });
  const code = filesIn(root).map((path) => ({ path, text: readFileSync(path, 'utf8') }));
  const facts = [
    ...json.kinds.map((kind) => kind.id).filter((id) => id !== 'other'),
    ...json.items.map((item) => item.id),
    ...json.branches.map((branch) => branch.name),
    ...json.areas.map((area) => area.name),
    ...json.explore.interests.map((interest) => interest.id),
    ...json.holidays.list.map((holiday) => holiday.name),
    ...json.meals.flatMap((meal) => [meal.name.fil, meal.name.en]),
  ];

  it.each(facts)('does not mention "%s" as a value', (fact) => {
    const escaped = fact.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(`['"\`]${escaped}['"\`]`);
    expect(code.filter(({ text }) => pattern.test(text)).map(({ path }) => path)).toEqual([]);
  });

  it('keeps vehicle numbers and fares out of the planning code', () => {
    const planning = code.filter(({ path }) => /src.(engine|language|trip)/.test(path));
    const { expresswayMinCc, usualCc } = json.vehicle;
    const numbers = [expresswayMinCc, usualCc, json.travel.detour, json.travel.commute.baseFare];
    for (const number of numbers) {
      const pattern = new RegExp(`(?<![\\d.])${String(number).replace('.', '\\.')}(?![\\d.])`);
      expect(planning.filter(({ text }) => pattern.test(text)).map(({ path }) => path)).toEqual([]);
    }
  });
});
