import * as Crypto from 'expo-crypto';
import { create } from 'zustand';

import { openDatabase } from '@/data/openDatabase';
import { type Item, Repository, type Settings, settingsSchema } from '@/data/repository';
import { toIsoDate, toMinute } from '@/engine';
import { NO_ERRANDS } from '@/language/errands';
import { bundledRules, combineRules, type MyKind, NO_PACE, parseRules } from '@/rules/rules';
import type { BaseRules, Pace, Rules } from '@/rules/schema';
import { ai } from '@/services/ai';
import { cancelAllReminders, cancelReminder } from '@/services/reminders';
import type { FileStore } from '@/services/explore';
import { clearRoads } from '@/services/roads';
import { checkRules } from '@/services/rulesUpdate';
import type { Trip } from '@/trip/model';
import { usedPlaces } from '@/trip/places';
import {
  createTrip,
  type Defaults,
  finishTrip,
  keptItems,
  measuredStops,
  measuredTravels,
  translateTrip,
} from '@/trip/trip';

export const newId = (): string => Crypto.randomUUID();
export const nowMinute = (): number => toMinute(new Date());
export const todayDate = (): string => toIsoDate(new Date());

/** Everything the rules are put together from. */
interface RuleParts {
  baseRules: BaseRules;
  myKinds: readonly MyKind[];
  learned: Readonly<Record<string, number>>;
  pace: Pace;
}

interface AppState extends RuleParts {
  status: 'loading' | 'ready' | 'failed';
  trips: readonly Trip[];
  items: readonly Item[];
  settings: Settings;
  /** The rules in use, with this user's own values already applied. */
  rules: Rules;
  rulesCheck: 'idle' | 'checking' | 'current' | 'updated' | 'offline' | 'damaged';
  /** True when the phone refused to save, for example because it is full. */
  hasSaveProblem: boolean;
  /** Goes up when road times arrive, so plans are worked out again. */
  roadsVersion: number;
  today: string;
  now: number;

  open(): Promise<void>;
  tick(): void;
  updateRules(): Promise<void>;
  saveTrip(trip: Trip): void;
  deleteTrip(trip: Trip): void;
  completeTrip(trip: Trip): void;
  setHeld(id: string, isHeld: boolean): void;
  /** Returns the new item's id. */
  addItem(name: string, isHeld?: boolean, id?: string): string;
  deleteItem(id: string): void;
  saveMyKind(kind: MyKind): void;
  deleteMyKind(id: string): void;
  changeSettings(change: Partial<Settings>): void;
  roadsLoaded(): void;
  deleteEverything(): Promise<void>;
}

let repository: Repository | null = null;

/** Lists saved on the phone. A full phone must not stop the user from seeing a new list. */
export const savedFiles: FileStore = {
  read: async (name) => (await repository?.files.read(name)) ?? null,
  write: async (name, file) => {
    await repository?.files.write(name, file).catch((error: unknown) => {
      console.error('Could not save a list', error);
    });
  },
};

function itemsFor(rules: BaseRules, saved: readonly Item[]): Item[] {
  return [
    ...rules.items.map(
      ({ id }) => saved.find((item) => item.id === id) ?? { id, name: null, isHeld: false },
    ),
    ...saved.filter((item) => item.name !== null),
  ];
}

const NO_PARTS: RuleParts = { baseRules: bundledRules, myKinds: [], learned: {}, pace: NO_PACE };
const DEFAULT_SETTINGS = settingsSchema.parse({});

const rulesFrom = (parts: RuleParts, settings: Settings): Rules =>
  combineRules(parts.baseRules, {
    kinds: parts.myKinds,
    travel: settings.myTravel,
    learnedMinutes: parts.learned,
    pace: parts.pace,
  });

/** A reminder is wrong once the day, the time, or the stops change. */
const isReminderStale = (before: Trip, after: Trip): boolean =>
  before.date !== after.date ||
  before.departAt !== after.departAt ||
  before.stops !== after.stops ||
  after.status !== 'planned';

const withoutItem = <T extends { needs: string[]; gives: string[] }>(thing: T, id: string): T => ({
  ...thing,
  needs: thing.needs.filter((other) => other !== id),
  gives: thing.gives.filter((other) => other !== id),
});

export const useApp = create<AppState>()((set, get) => {
  /** Writes run one after another, in the order the user made them. */
  let writes: Promise<unknown> = Promise.resolve();
  const write = (job: (repo: Repository) => Promise<unknown>): void => {
    writes = writes
      .then(() => (repository ? job(repository) : undefined))
      .then(() => {
        if (get().hasSaveProblem) set({ hasSaveProblem: false });
      })
      .catch((error: unknown) => {
        console.error('Could not save', error);
        set({ hasSaveProblem: true });
      });
  };
  const changeRules = (change: Partial<RuleParts>, settings = get().settings): void => {
    const { baseRules, myKinds, learned, pace } = { ...get(), ...change };
    const parts = { baseRules, myKinds, learned, pace };
    set({ ...parts, rules: rulesFrom(parts, settings) });
  };

  return {
    ...NO_PARTS,
    status: 'loading',
    trips: [],
    items: itemsFor(bundledRules, []),
    settings: DEFAULT_SETTINGS,
    rules: rulesFrom(NO_PARTS, DEFAULT_SETTINGS),
    rulesCheck: 'idle',
    hasSaveProblem: false,
    roadsVersion: 0,
    today: todayDate(),
    now: nowMinute(),

    async open() {
      set({ status: 'loading' });
      try {
        repository ??= await Repository.open(await openDatabase());
        const repo = repository;
        const [trips, items, settings, learned, pace, myKinds, rulesText] = await Promise.all([
          repo.trips(),
          repo.items(),
          repo.settings(),
          repo.usualMinutes(),
          repo.pace(),
          repo.myKinds(),
          repo.rulesText(),
        ]);
        const saved = rulesText === null ? null : parseRules(rulesText);
        // An app update can bring newer rules than the last download.
        const baseRules = saved && saved.revision > bundledRules.revision ? saved : bundledRules;
        const parts = { baseRules, myKinds, learned, pace };
        set({
          ...parts,
          status: 'ready',
          trips,
          items: itemsFor(baseRules, items),
          settings,
          rules: rulesFrom(parts, settings),
        });
      } catch (error) {
        console.error('Could not open saved data', error);
        set({ status: 'failed' });
      }
    },

    tick() {
      const now = nowMinute();
      const today = todayDate();
      if (now !== get().now || today !== get().today) set({ now, today });
    },

    async updateRules() {
      if (get().rulesCheck === 'checking') return;
      set({ rulesCheck: 'checking' });
      const update = await checkRules(get().baseRules);
      if (update.state !== 'newer') return set({ rulesCheck: update.state });
      const own = get().items.filter((item) => item.name !== null || item.isHeld);
      changeRules({ baseRules: update.rules });
      set({ rulesCheck: 'updated', items: itemsFor(update.rules, own) });
      write((repo) => repo.saveRulesText(update.text));
    },

    saveTrip(trip) {
      const before = get().trips.find((other) => other.id === trip.id);
      let next = trip;
      if (before?.reminderId && isReminderStale(before, trip)) {
        void cancelReminder(before.reminderId).catch(() => undefined);
        next = { ...trip, reminderId: null };
      }
      set(({ trips }) => ({
        trips: before ? trips.map((t) => (t.id === next.id ? next : t)) : [...trips, next],
      }));
      write((repo) => repo.saveTrip(next));
    },

    deleteTrip(trip) {
      set(({ trips }) => ({ trips: trips.filter((other) => other.id !== trip.id) }));
      if (trip.reminderId) void cancelReminder(trip.reminderId).catch(() => undefined);
      write((repo) => repo.deleteTrip(trip.id));
    },

    completeTrip(trip) {
      const { saveTrip, setHeld, items, rules } = get();
      saveTrip(finishTrip(trip));
      for (const id of keptItems(trip, rules)) {
        if (items.some((item) => item.id === id && !item.isHeld)) setHeld(id, true);
      }
      write(async (repo) => {
        for (const { kind, minutes } of measuredStops(trip)) await repo.addMeasure(kind, minutes);
        for (const travel of measuredTravels(trip)) await repo.addTravel(travel);
        changeRules({ learned: await repo.usualMinutes(), pace: await repo.pace() });
      });
    },

    setHeld(id, isHeld) {
      const item = get().items.find((other) => other.id === id);
      if (!item) return;
      const changed = { ...item, isHeld };
      set(({ items }) => ({ items: items.map((other) => (other.id === id ? changed : other)) }));
      write((repo) => repo.saveItem(changed));
    },

    addItem(name, isHeld = true, id = newId()) {
      const known = get().items.find((item) => item.id === id);
      if (known) return id;
      const item: Item = { id, name, isHeld };
      set(({ items }) => ({ items: [...items, item] }));
      write((repo) => repo.saveItem(item));
      return id;
    },

    deleteItem(id) {
      const { trips, myKinds, saveTrip, saveMyKind } = get();
      const uses = (thing: { needs: string[]; gives: string[] }): boolean =>
        thing.needs.includes(id) || thing.gives.includes(id);
      for (const trip of trips) {
        if (!trip.stops.some(uses)) continue;
        saveTrip({ ...trip, stops: trip.stops.map((stop) => withoutItem(stop, id)) });
      }
      for (const kind of myKinds) if (uses(kind)) saveMyKind(withoutItem(kind, id));
      set(({ items }) => ({ items: items.filter((item) => item.id !== id) }));
      write((repo) => repo.deleteItem(id));
    },

    saveMyKind(kind) {
      const { myKinds } = get();
      const isKnown = myKinds.some((other) => other.id === kind.id);
      changeRules({
        myKinds: isKnown ? myKinds.map((k) => (k.id === kind.id ? kind : k)) : [...myKinds, kind],
      });
      write((repo) => repo.saveMyKind(kind));
    },

    deleteMyKind(id) {
      changeRules({ myKinds: get().myKinds.filter((kind) => kind.id !== id) });
      write((repo) => repo.deleteMyKind(id));
    },

    changeSettings(change) {
      const settings = { ...get().settings, ...change };
      set({ settings });
      if (change.myTravel) changeRules({}, settings);
      write((repo) => repo.saveSettings(change));
      const { language } = change;
      if (!language) return;
      const trips = get().trips.map((trip) => translateTrip(trip, get().rules, language));
      set({ trips });
      for (const trip of trips) write((repo) => repo.saveTrip(trip));
    },

    roadsLoaded: () => set(({ roadsVersion }) => ({ roadsVersion: roadsVersion + 1 })),

    async deleteEverything() {
      write((repo) => repo.deleteEverything());
      await writes;
      await Promise.allSettled([cancelAllReminders(), ai.remove()]);
      clearRoads();
      set({
        ...NO_PARTS,
        trips: [],
        items: itemsFor(bundledRules, []),
        settings: DEFAULT_SETTINGS,
        rules: rulesFrom(NO_PARTS, DEFAULT_SETTINGS),
        rulesCheck: 'idle',
      });
    },
  };
});

export function tripDefaults(): Defaults {
  const { settings, items, rules, trips } = useApp.getState();
  return {
    rules,
    language: settings.language,
    today: todayDate(),
    now: nowMinute(),
    start: settings.home,
    ride: settings.ride,
    held: items.filter((item) => item.isHeld).map((item) => item.id),
    used: usedPlaces(trips),
    newId,
  };
}

/** A saved trip with no stops. One that was opened and left empty is used again. */
export function emptyTrip(): Trip {
  const { trips, saveTrip } = useApp.getState();
  const old = trips.find((trip) => trip.stops.length === 0);
  const trip = { ...createTrip(NO_ERRANDS, tripDefaults()), ...(old ? { id: old.id } : {}) };
  saveTrip(trip);
  return trip;
}
