import { DatabaseSync } from 'node:sqlite';

import { readErrands } from '@/language/reader';
import { AREAS } from '@/trip/places';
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

let nextId = 0;
const sampleTrip = (): Trip =>
  createTrip(readErrands('DFA ng 2 PM, tapos kain'), {
    language: 'fil',
    today: '2027-01-05',
    now: 7 * 60,
    start: AREAS[0]!,
    ride: { type: 'commute' },
    held: [],
    learned: {},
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
