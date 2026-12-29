import { z } from 'zod';

import { itemOf, kindOf, termsOf } from '@/rules/rules';
import type { BaseRules, Kind } from '@/rules/schema';

const minute = z.number().int().min(0).max(1440);

/** What the app understood. Both the fast reader and the AI must return this shape. */
export const errandsSchema = z.object({
  errands: z
    .array(
      z.object({
        kind: z.string().min(1).max(64),
        title: z.string().trim().max(40).nullable(),
        at: minute.nullable(),
        must: z.boolean(),
        /** What the user will do there, when the words say it. */
        service: z.string().max(64).nullable().default(null),
      }),
    )
    .max(20),
  has: z.array(z.string().max(64)).max(50),
  dayOffset: z.number().int().min(0).max(31).nullable(),
  weekday: z.number().int().min(0).max(6).nullable(),
  departAt: minute.nullable(),
  returnBy: minute.nullable(),
  budget: z.number().min(0).max(1_000_000).nullable(),
  ride: z.enum(['commute', 'motor', 'car']).nullable(),
  /** Somewhere to look around, and what the user likes there. */
  explore: z
    .object({
      place: z.string().trim().min(1).max(60),
      interests: z.array(z.string().max(64)).max(30),
    })
    .nullable()
    .default(null),
});

export type Errands = z.infer<typeof errandsSchema>;
export const NO_ERRANDS: Errands = {
  errands: [],
  has: [],
  dayOffset: null,
  weekday: null,
  departAt: null,
  returnBy: null,
  budget: null,
  ride: null,
  explore: null,
};
export type Errand = Errands['errands'][number];
export type CompleteErrand = Errand & { neededBy: string | null };

/** The service of an office that hands out this item. */
export const serviceGiving = (kind: Kind, item: string): string | null =>
  kind.services.find((service) => service.gives.includes(item))?.id ?? null;

/** Adds the stops needed to get missing items, such as an ATM before the PSA. */
export function addPrerequisites(
  errands: readonly Errand[],
  held: readonly string[],
  rules: BaseRules,
): CompleteErrand[] {
  const list: CompleteErrand[] = errands.map((errand) => ({ ...errand, neededBy: null }));
  for (let i = 0; i < list.length; i += 1) {
    const errand = list[i] as CompleteErrand;
    for (const item of termsOf(kindOf(rules, errand.kind), errand.service).needs) {
      const isCovered =
        held.includes(item) ||
        list.some((other) =>
          termsOf(kindOf(rules, other.kind), other.service).gives.includes(item),
        );
      const source = itemOf(rules, item)?.from;
      if (isCovered || !source) continue;
      list.push({
        kind: source,
        title: null,
        at: null,
        must: errand.must,
        service: serviceGiving(kindOf(rules, source), item),
        neededBy: item,
      });
    }
  }
  return list;
}
