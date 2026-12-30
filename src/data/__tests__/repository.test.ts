import { DatabaseSync } from 'node:sqlite';

import { readSentence } from '@testing/readSentence';
import { bundledRules, combineRules, NO_VALUES } from '@/rules/rules';
import { areasIn } from '@/trip/places';
import { createTrip } from '@/trip/trip';
import type { Trip } from '@/trip/model';
import type { Database } from '../database';
import { Repository } from '../repository';

function memoryDatabase(): Database & { raw: DatabaseSync } {
  const raw = new DatabaseSync(':memory:');
  return {
    raw,
    exec: async (sql) => raw.exec(sql),
    run: async (sql, params = []) => void raw.prepare(sql).run(...params),
    all: async <T>(sql: string, params: readonly (string | number | null)[] = []) =>
      raw.prepare(sql).all(...params) as T[],
  };
}

const RULES = combineRules(bundledRules, NO_VALUES);
let nextId = 0;
const sampleTrip = (): Trip =>
  createTrip(readSentence('DFA ng 2 PM, tapos kain', RULES), {
    rules: RULES,
    language: 'fil',
    today: '2027-01-05',
    now: 7 * 60,
    start: areasIn(RULES)[0]!,
    ride: { type: 'commute' },
    held: [],
    used: [],
    newId: () => `id-${(nextId += 1)}`,
  });

describe('Repository', () => {
  it('saves, updates, and deletes trips', async () => {
    const repo = await Repository.open(memoryDatabase());
    const trip = sampleTrip();
    await repo.saveTrip(trip);
    await repo.saveTrip({ ...trip, name: 'Bago' });
    expect(await repo.trips()).toEqual([{ ...trip, name: 'Bago' }]);
    await repo.deleteTrip(trip.id);
    expect(await repo.trips()).toEqual([]);
  });

  it('keeps data when opened again', async () => {
    const db = memoryDatabase();
    await (await Repository.open(db)).saveItem({ id: 'cash', name: null, isHeld: true });
    const items = await (await Repository.open(db)).items();
    expect(items).toEqual([{ id: 'cash', name: null, isHeld: true }]);
  });

  it('skips a damaged trip and still opens', async () => {
    const db = memoryDatabase();
    const repo = await Repository.open(db);
    await repo.saveTrip(sampleTrip());
    db.raw.exec("INSERT INTO trips VALUES ('bad', '2027-01-01', 'planned', '{oops')");
    expect(await repo.trips()).toHaveLength(1);
  });

  it('refuses to store an invalid trip', async () => {
    const repo = await Repository.open(memoryDatabase());
    await expect(repo.saveTrip({ ...sampleTrip(), departAt: -5 })).rejects.toThrow();
  });

  it('is safe against quotes in names', async () => {
    const repo = await Repository.open(memoryDatabase());
    const trip = { ...sampleTrip(), name: "x'); DROP TABLE trips; --" };
    await repo.saveTrip(trip);
    expect((await repo.trips())[0]?.name).toBe(trip.name);
  });

  it('learns the usual time from the last five visits', async () => {
    const repo = await Repository.open(memoryDatabase());
    for (const minutes of [500, 60, 70, 80, 90, 300]) await repo.addMeasure('psa', minutes);
    expect(await repo.usualMinutes()).toEqual({ psa: 80 });
  });

  it('starts with commute and merges saved settings', async () => {
    const repo = await Repository.open(memoryDatabase());
    expect((await repo.settings()).ride).toEqual({ type: 'commute' });
    await repo.saveSettings({ language: 'en', ride: { type: 'motor', cc: 155 } });
    expect(await repo.settings()).toMatchObject({ language: 'en', ride: { cc: 155 }, is3D: true });
  });

  it('upgrades a database made by the first version', async () => {
    const db = memoryDatabase();
    await Repository.open(db);
    db.raw.exec(
      'DROP TABLE my_kinds; DROP TABLE measured_travels; DROP TABLE saved_files; PRAGMA user_version = 1;',
    );
    const repo = await Repository.open(db);
    expect(await repo.myKinds()).toEqual([]);
    expect((await repo.pace()).estimate.commute).toBe(1);
  });

  it('keeps the newest copy of a downloaded list, and deletes it with everything', async () => {
    const repo = await Repository.open(memoryDatabase());
    await repo.files.write('index', { text: 'old', version: '1' });
    await repo.files.write('index', { text: 'new', version: '2' });
    expect(await repo.files.read('index')).toEqual({ text: 'new', version: '2' });
    await repo.deleteEverything();
    expect(await repo.files.read('index')).toBeNull();
  });

  it('keeps good settings when one is damaged', async () => {
    const db = memoryDatabase();
    const repo = await Repository.open(db);
    await repo.saveSettings({ language: 'en' });
    db.raw.exec("INSERT INTO settings VALUES ('ride', '\"rocket\"')");
    expect(await repo.settings()).toMatchObject({ language: 'en', ride: { type: 'commute' } });
  });

  it('learns the pace only after three real trips', async () => {
    const repo = await Repository.open(memoryDatabase());
    const travel = { ride: 'commute', source: 'estimate' } as const;
    await repo.addTravel({ ...travel, ratio: 1.4 });
    await repo.addTravel({ ...travel, ratio: 1.6 });
    expect((await repo.pace()).estimate.commute).toBe(1);
    await repo.addTravel({ ...travel, ratio: 1.5 });
    expect((await repo.pace()).estimate.commute).toBe(1.5);
    expect((await repo.pace()).road.commute).toBe(1);
  });

  it('keeps downloaded rules apart from settings', async () => {
    const repo = await Repository.open(memoryDatabase());
    await repo.saveRulesText('{"revision":2}');
    expect(await repo.rulesText()).toBe('{"revision":2}');
    expect((await repo.settings()).language).toBe('fil');
  });

  it('deletes everything on request', async () => {
    const repo = await Repository.open(memoryDatabase());
    await repo.saveTrip(sampleTrip());
    await repo.saveItem({ id: 'cash', name: null, isHeld: true });
    await repo.saveSettings({ language: 'en' });
    await repo.addMeasure('psa', 60);
    await repo.deleteEverything();
    expect(await repo.trips()).toEqual([]);
    expect(await repo.items()).toEqual([]);
    expect(await repo.usualMinutes()).toEqual({});
    expect((await repo.settings()).language).toBe('fil');
  });
});
