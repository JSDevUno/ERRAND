import { z } from 'zod';

import { type MyKind, myKindSchema, myTravelSchema, NO_VALUES, paceFrom } from '@/rules/rules';
import type { Pace } from '@/rules/schema';
import { placeSchema, rideSchema, type Trip, tripSchema } from '@/trip/model';
import type { FileStore, SavedFile } from '@/services/explore';
import type { MeasuredTravel } from '@/trip/trip';
import { type Database, migrate } from './database';

export interface Item {
  id: string;
  /** Null for built-in items, whose names are translated. */
  name: string | null;
  isHeld: boolean;
}

export const settingsSchema = z.object({
  language: z.enum(['fil', 'en']).default('fil'),
  ride: rideSchema.default({ type: 'commute' }),
  home: placeSchema.nullable().default(null),
  is3D: z.boolean().default(true),
  isVoiceOn: z.boolean().default(true),
  /** Real driving times. Sends stop locations to a routing server, so it can be turned off. */
  usesRoadTimes: z.boolean().default(true),
  /** The user has answered the first offer to download the AI. */
  hasSeenAiOffer: z.boolean().default(false),
  /** Null uses the time in the rules. */
  lastRideHome: z.number().int().min(0).max(1440).nullable().default(null),
  myTravel: myTravelSchema.default(NO_VALUES.travel),
});
export type Settings = z.infer<typeof settingsSchema>;

const MEASURES_USED = 5;
const RULES_KEY = 'rules-file';

export class Repository {
  private constructor(private readonly db: Database) {}

  static async open(db: Database): Promise<Repository> {
    await migrate(db);
    return new Repository(db);
  }

  async trips(): Promise<Trip[]> {
    const rows = await this.db.all<{ data: string }>('SELECT data FROM trips ORDER BY date, id');
    // A damaged row is skipped so one bad trip cannot stop the app from opening.
    return rows.flatMap((row) => parseJson(row.data, tripSchema) ?? []);
  }

  async saveTrip(trip: Trip): Promise<void> {
    await this.db.run(
      `INSERT INTO trips (id, date, status, data) VALUES (?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET date = excluded.date, status = excluded.status, data = excluded.data`,
      [trip.id, trip.date, trip.status, JSON.stringify(tripSchema.parse(trip))],
    );
  }

  async deleteTrip(id: string): Promise<void> {
    await this.db.run('DELETE FROM trips WHERE id = ?', [id]);
  }

  async items(): Promise<Item[]> {
    const rows = await this.db.all<{ id: string; name: string | null; is_held: number }>(
      'SELECT id, name, is_held FROM items ORDER BY rowid',
    );
    return rows.map((row) => ({ id: row.id, name: row.name, isHeld: row.is_held === 1 }));
  }

  async deleteItem(id: string): Promise<void> {
    await this.db.run('DELETE FROM items WHERE id = ?', [id]);
  }

  async saveItem(item: Item): Promise<void> {
    await this.db.run(
      `INSERT INTO items (id, name, is_held) VALUES (?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET name = excluded.name, is_held = excluded.is_held`,
      [item.id, item.name, item.isHeld ? 1 : 0],
    );
  }

  async addMeasure(kind: string, minutes: number): Promise<void> {
    await this.db.run('INSERT INTO measured_stops (kind, minutes) VALUES (?, ?)', [kind, minutes]);
  }

  /** Middle value of the last few visits, so one very long queue does not skew it. */
  async usualMinutes(): Promise<Record<string, number>> {
    const rows = await this.db.all<{ kind: string; minutes: number }>(
      'SELECT kind, minutes FROM measured_stops ORDER BY id DESC',
    );
    const byKind = new Map<string, number[]>();
    for (const { kind, minutes } of rows) {
      const list = byKind.get(kind) ?? [];
      if (list.length < MEASURES_USED) byKind.set(kind, [...list, minutes]);
    }
    return Object.fromEntries(
      [...byKind].map(([kind, list]) => {
        const sorted = [...list].sort((a, b) => a - b);
        return [kind, sorted[Math.floor(sorted.length / 2)] as number];
      }),
    );
  }

  async addTravel({ ride, source, ratio }: MeasuredTravel): Promise<void> {
    await this.db.run('INSERT INTO measured_travels (ride, source, ratio) VALUES (?, ?, ?)', [
      ride,
      source,
      ratio,
    ]);
  }

  async pace(): Promise<Pace> {
    return paceFrom(
      await this.db.all<MeasuredTravel>(
        'SELECT ride, source, ratio FROM measured_travels ORDER BY id DESC LIMIT 500',
      ),
    );
  }

  async myKinds(): Promise<MyKind[]> {
    const rows = await this.db.all<{ data: string }>('SELECT data FROM my_kinds ORDER BY rowid');
    return rows.flatMap((row) => parseJson(row.data, myKindSchema) ?? []);
  }

  async saveMyKind(kind: MyKind): Promise<void> {
    await this.db.run(
      'INSERT INTO my_kinds (id, data) VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET data = excluded.data',
      [kind.id, JSON.stringify(myKindSchema.parse(kind))],
    );
  }

  async deleteMyKind(id: string): Promise<void> {
    await this.db.run('DELETE FROM my_kinds WHERE id = ?', [id]);
  }

  /** Text of the newest rules downloaded, or null. */
  async rulesText(): Promise<string | null> {
    const [row] = await this.db.all<{ value: string }>('SELECT value FROM settings WHERE key = ?', [
      RULES_KEY,
    ]);
    return row?.value ?? null;
  }

  async saveRulesText(text: string): Promise<void> {
    await this.db.run(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
      [RULES_KEY, text],
    );
  }

  /** Downloaded lists of places. */
  readonly files: FileStore = {
    read: async (name) => {
      const [row] = await this.db.all<SavedFile>(
        'SELECT text, version FROM saved_files WHERE name = ?',
        [name],
      );
      return row ?? null;
    },
    write: (name, { text, version }) =>
      this.db.run(
        `INSERT INTO saved_files (name, text, version) VALUES (?, ?, ?)
         ON CONFLICT (name) DO UPDATE SET text = excluded.text, version = excluded.version`,
        [name, text, version],
      ),
  };

  async settings(): Promise<Settings> {
    const rows = await this.db.all<{ key: string; value: string }>(
      'SELECT key, value FROM settings WHERE key <> ?',
      [RULES_KEY],
    );
    const stored = Object.fromEntries(
      rows.map((row) => [row.key, parseJson(row.value, z.unknown())]),
    );
    const parsed = settingsSchema.safeParse(stored);
    if (parsed.success) return parsed.data;
    // Drop only the damaged values, not every setting.
    const bad = new Set(parsed.error.issues.map((issue) => String(issue.path[0])));
    return settingsSchema.parse(
      Object.fromEntries(Object.entries(stored).filter(([key]) => !bad.has(key))),
    );
  }

  async saveSettings(change: Partial<Settings>): Promise<void> {
    for (const [key, value] of Object.entries(change)) {
      await this.db.run(
        'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
        [key, JSON.stringify(value)],
      );
    }
  }

  async deleteEverything(): Promise<void> {
    await this.db.exec(
      'DELETE FROM trips; DELETE FROM items; DELETE FROM measured_stops; DELETE FROM measured_travels; DELETE FROM my_kinds; DELETE FROM saved_files; DELETE FROM settings;',
    );
    await this.db.exec('VACUUM');
  }
}

function parseJson<T>(text: string, schema: z.ZodType<T>): T | undefined {
  try {
    const result = schema.safeParse(JSON.parse(text));
    return result.success ? result.data : undefined;
  } catch {
    return undefined;
  }
}
