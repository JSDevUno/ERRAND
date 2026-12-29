import { z } from 'zod';

import { itemOf, kindOf } from '@/rules/rules';
import type { BaseRules } from '@/rules/schema';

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
});

export type Errands = z.infer<typeof errandsSchema>;
export type Errand = Errands['errands'][number];
export type CompleteErrand = Errand & { neededBy: string | null };

/** Adds the stops needed to get missing items, such as an ATM before the PSA. */
export function addPrerequisites(
  errands: readonly Errand[],
  held: readonly string[],
  rules: BaseRules,
): CompleteErrand[] {
  const list: CompleteErrand[] = errands.map((errand) => ({ ...errand, neededBy: null }));
  for (let i = 0; i < list.length; i += 1) {
    const errand = list[i] as CompleteErrand;
    for (const item of kindOf(rules, errand.kind).needs) {
      const isCovered =
        held.includes(item) || list.some((other) => kindOf(rules, other.kind).gives.includes(item));
      const source = itemOf(rules, item)?.from;
      if (isCovered || !source) continue;
      list.push({ kind: source, title: null, at: null, must: errand.must, neededBy: item });
    }
  }
  return list;
}
