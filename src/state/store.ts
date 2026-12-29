import * as Crypto from 'expo-crypto';
import { create } from 'zustand';

import { openDatabase } from '@/data/openDatabase';
import { type Item, Repository, type Settings, settingsSchema } from '@/data/repository';
import { toIsoDate, toMinute } from '@/engine';
import { ITEM_IDS } from '@/language/kinds';
import { ai } from '@/services/ai';
import { cancelAllReminders, cancelReminder } from '@/services/reminders';
import { clearRoads } from '@/services/roads';
import type { Trip } from '@/trip/model';
import { type Defaults, finishTrip, measuredStops } from '@/trip/trip';

export const newId = (): string => Crypto.randomUUID();
export const nowMinute = (): number => toMinute(new Date());
export const todayDate = (): string => toIsoDate(new Date());

interface AppState {
  status: 'loading' | 'ready' | 'failed';
  trips: readonly Trip[];
  items: readonly Item[];
  settings: Settings;
  learned: Readonly<Record<string, number>>;
  /** Goes up when road times arrive, so plans are worked out again. */
  roadsVersion: number;

  open(): Promise<void>;
  saveTrip(trip: Trip): void;
  deleteTrip(trip: Trip): void;
  completeTrip(trip: Trip): void;
  setHeld(id: string, isHeld: boolean): void;
  addItem(name: string): void;
  changeSettings(change: Partial<Settings>): void;
  roadsLoaded(): void;
  deleteEverything(): Promise<void>;
}

let repository: Repository | null = null;

/** Writes run one after another, in the order the user made them. */
let writes: Promise<unknown> = Promise.resolve();
function write(job: (repo: Repository) => Promise<unknown>): void {
  writes = writes
    .then(() => (repository ? job(repository) : undefined))
    .catch((error: unknown) => console.error('Could not save', error));
}

const builtInItems = (saved: readonly Item[]): Item[] => [
  ...ITEM_IDS.map(
    (id) => saved.find((item) => item.id === id) ?? { id, name: null, isHeld: false },
  ),
  ...saved.filter((item) => item.name !== null),
];

export const useApp = create<AppState>()((set, get) => ({
  status: 'loading',
  trips: [],
  items: builtInItems([]),
  settings: settingsSchema.parse({}),
  learned: {},
  roadsVersion: 0,

  async open() {
    set({ status: 'loading' });
    try {
      repository ??= await Repository.open(await openDatabase());
      const [trips, items, settings, learned] = await Promise.all([
        repository.trips(),
        repository.items(),
        repository.settings(),
        repository.usualMinutes(),
      ]);
      set({ status: 'ready', trips, items: builtInItems(items), settings, learned });
    } catch (error) {
      console.error('Could not open saved data', error);
      set({ status: 'failed' });
    }
  },

  saveTrip(trip) {
    const isKnown = get().trips.some((other) => other.id === trip.id);
    set(({ trips }) => ({
      trips: isKnown ? trips.map((t) => (t.id === trip.id ? trip : t)) : [...trips, trip],
    }));
    write((repo) => repo.saveTrip(trip));
  },

  deleteTrip(trip) {
    set(({ trips }) => ({ trips: trips.filter((other) => other.id !== trip.id) }));
    if (trip.reminderId) void cancelReminder(trip.reminderId);
    write((repo) => repo.deleteTrip(trip.id));
  },

  completeTrip(trip) {
    get().saveTrip(finishTrip(trip));
    write(async (repo) => {
      for (const { kind, minutes } of measuredStops(trip)) await repo.addMeasure(kind, minutes);
      set({ learned: await repo.usualMinutes() });
    });
  },

  setHeld(id, isHeld) {
    const item = get().items.find((other) => other.id === id);
    if (!item) return;
    const changed = { ...item, isHeld };
    set(({ items }) => ({ items: items.map((other) => (other.id === id ? changed : other)) }));
    write((repo) => repo.saveItem(changed));
  },

  addItem(name) {
    const item: Item = { id: newId(), name, isHeld: true };
    set(({ items }) => ({ items: [...items, item] }));
    write((repo) => repo.saveItem(item));
  },

  changeSettings(change) {
    set(({ settings }) => ({ settings: { ...settings, ...change } }));
    write((repo) => repo.saveSettings(change));
  },

  roadsLoaded: () => set(({ roadsVersion }) => ({ roadsVersion: roadsVersion + 1 })),

  async deleteEverything() {
    write((repo) => repo.deleteEverything());
    await writes;
    await Promise.allSettled([cancelAllReminders(), ai.remove()]);
    clearRoads();
    set({
      trips: [],
      items: builtInItems([]),
      settings: settingsSchema.parse({}),
      learned: {},
    });
  },
}));

export function tripDefaults(): Defaults {
  const { settings, items, learned } = useApp.getState();
  return {
    language: settings.language,
    today: todayDate(),
    now: nowMinute(),
    start: settings.home,
    ride: settings.ride,
    held: items.filter((item) => item.isHeld).map((item) => item.id),
    learned,
    newId,
  };
}
