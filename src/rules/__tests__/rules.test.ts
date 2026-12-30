import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { answerJsonSchema, understandPrompt } from '@/language/understand';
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
    expect(understandPrompt(rules)).toContain('my-1 (Mananahi');
    expect(JSON.stringify(answerJsonSchema(rules))).toContain('"my-1"');
  });

  it('treats a kind that no longer exists as a plain stop', () => {
    expect(kindOf(bundledRules, 'my-deleted').id).toBe('other');
  });

  it('limits what one strange week can teach', () => {
    const trips = Array(5).fill({ ride: 'car', source: 'road', ratio: 50 });
    expect(paceFrom(trips).road.car).toBe(3);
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

describe('no words in the rules', () => {
  it('has no list of words to understand sentences with', () => {
    const keys = new Set<string>();
    JSON.stringify(json, (key, value: unknown) => {
      if (Array.isArray(value)) keys.add(key);
      return value;
    });
    expect([...keys]).not.toContain('words');
    expect([...keys].filter((key) => /words|terms|synonym/i.test(key))).toEqual([]);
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
