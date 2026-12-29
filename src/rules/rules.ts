import { z } from 'zod';

import bundledJson from '../../rules.json';
import {
  type BaseRules,
  type Kind,
  OTHER,
  type Pace,
  type RideType,
  type RuleItem,
  type Rules,
  type Service,
  rulesSchema,
  type Travel,
  travelSchema,
} from './schema';

/** The copy packed into the app, used until a newer one is downloaded. */
export const bundledRules: BaseRules = rulesSchema.parse(bundledJson);

/** Reads a downloaded or saved file. Null when anything in it is not as expected. */
export function parseRules(text: string): BaseRules | null {
  try {
    const result = rulesSchema.safeParse(JSON.parse(text));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

/** What the user decided for one kind of stop. A new kind has a name and words. */
export const myKindSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().trim().min(1).max(60).nullable(),
  minutes: z.number().int().min(1).max(720),
  cost: z.number().min(0).max(1_000_000),
  hours: z
    .array(
      z
        .object({
          open: z.number().int().min(0).max(1440),
          close: z.number().int().min(0).max(1440),
        })
        .nullable(),
    )
    .length(7),
  isOffice: z.boolean(),
  isNearby: z.boolean(),
  needs: z.array(z.string().max(64)).max(20),
  gives: z.array(z.string().max(64)).max(20),
});
export type MyKind = z.infer<typeof myKindSchema>;

export const myTravelSchema = z.object({
  commute: travelSchema.shape.commute.partial(),
  motor: travelSchema.shape.motor.partial(),
  car: travelSchema.shape.car.partial(),
});
export type MyTravel = z.infer<typeof myTravelSchema>;

export interface MyValues {
  kinds: readonly MyKind[];
  travel: MyTravel;
  /** Usual minutes per kind, from finished trips. */
  learnedMinutes: Readonly<Record<string, number>>;
  pace: Pace;
}

export const NO_PACE: Pace = {
  estimate: { commute: 1, motor: 1, car: 1 },
  road: { commute: 1, motor: 1, car: 1 },
};
export const NO_VALUES: MyValues = {
  kinds: [],
  travel: { commute: {}, motor: {}, car: {} },
  learnedMinutes: {},
  pace: NO_PACE,
};

/** Puts values together. The user's own choice wins, then real trips, then the file. */
export function combineRules(base: BaseRules, mine: MyValues): Rules {
  const known = base.kinds.map((kind): Kind => {
    const my = mine.kinds.find((other) => other.id === kind.id);
    const minutes = mine.learnedMinutes[kind.id] ?? kind.minutes;
    return my ? { ...kind, ...withoutName(my), isMine: true } : { ...kind, minutes };
  });
  const added = mine.kinds.flatMap((my): Kind[] =>
    my.name === null || base.kinds.some((kind) => kind.id === my.id)
      ? []
      : [
          {
            ...withoutName(my),
            name: { fil: my.name, en: my.name },
            words: [my.name.toLowerCase()],
            isFree: false,
            isMeal: false,
            services: [],
            checkedOn: null,
          },
        ],
  );
  const { commute, motor, car } = mine.travel;
  const travel: Travel = {
    ...base.travel,
    commute: { ...base.travel.commute, ...commute },
    motor: { ...base.travel.motor, ...motor },
    car: { ...base.travel.car, ...car },
  };
  return { ...base, kinds: [...known, ...added], travel, pace: mine.pace };
}

function withoutName({ name: _name, ...rest }: MyKind) {
  return rest;
}

/** The kind with this id. Falls back to a plain stop when it no longer exists. */
export function kindOf(rules: BaseRules, kindId: string): Kind {
  const found =
    rules.kinds.find((kind) => kind.id === kindId) ?? rules.kinds.find((kind) => kind.id === OTHER);
  if (!found) throw new Error('The rules have no kind for a plain stop');
  return found;
}

/** The chosen service. An office with only one needs no choosing. */
export function serviceOf(kind: Kind, serviceId: string | null): Service | undefined {
  if (serviceId === null && kind.services.length === 1) return kind.services[0];
  return kind.services.find((service) => service.id === serviceId);
}

/** What a stop needs, gives, and costs. Values the user taught win. */
export function termsOf(
  kind: Kind,
  serviceId: string | null,
): Pick<Kind, 'needs' | 'gives' | 'cost'> {
  return (kind.isMine ? undefined : serviceOf(kind, serviceId)) ?? kind;
}

export const itemOf = (rules: BaseRules, itemId: string): RuleItem | undefined =>
  rules.items.find((item) => item.id === itemId);

const RECENT = 7;
const LIMITS = { min: 0.5, max: 3 } as const;

/** Middle of the last few trips, so one unusual day does not change every plan. */
export function paceFrom(
  trips: readonly { ride: RideType; source: 'estimate' | 'road'; ratio: number }[],
): Pace {
  const middle = (ride: RideType, source: 'estimate' | 'road'): number => {
    const ratios = trips
      .filter((trip) => trip.ride === ride && trip.source === source)
      .slice(0, RECENT)
      .map((trip) => trip.ratio)
      .sort((a, b) => a - b);
    // Fewer than three trips say too little about the usual pace.
    if (ratios.length < 3) return 1;
    const ratio = ratios[Math.floor(ratios.length / 2)] ?? 1;
    return Math.min(LIMITS.max, Math.max(LIMITS.min, ratio));
  };
  const both = (source: 'estimate' | 'road') => ({
    commute: middle('commute', source),
    motor: middle('motor', source),
    car: middle('car', source),
  });
  return { estimate: both('estimate'), road: both('road') };
}
