import { z } from 'zod';

import { ITEM_IDS, type ItemId, KIND_IDS, KINDS, PROVIDERS } from './kinds';

const minute = z.number().int().min(0).max(1440);

/** What the app understood. Both the fast reader and the AI must return this shape. */
export const errandsSchema = z.object({
  errands: z
    .array(
      z.object({
        kind: z.enum(KIND_IDS),
        title: z.string().trim().max(40).nullable(),
        at: minute.nullable(),
        must: z.boolean(),
      }),
    )
    .max(20),
  has: z.array(z.enum(ITEM_IDS)),
  dayOffset: z.number().int().min(0).max(31).nullable(),
  weekday: z.number().int().min(0).max(6).nullable(),
  departAt: minute.nullable(),
  returnBy: minute.nullable(),
  budget: z.number().min(0).max(1_000_000).nullable(),
  ride: z.enum(['commute', 'motor', 'car']).nullable(),
});

export type Errands = z.infer<typeof errandsSchema>;
export type Errand = Errands['errands'][number];
export type CompleteErrand = Errand & { neededBy: ItemId | null };

/** Adds the stops needed to get missing items, such as an ATM before the PSA. */
export function addPrerequisites(
  errands: readonly Errand[],
  held: readonly string[],
): CompleteErrand[] {
  const list: CompleteErrand[] = errands.map((errand) => ({ ...errand, neededBy: null }));
  for (let i = 0; i < list.length; i += 1) {
    const errand = list[i] as CompleteErrand;
    for (const item of KINDS[errand.kind].needs) {
      const isCovered =
        held.includes(item) || list.some((other) => KINDS[other.kind].gives.includes(item));
      const provider = PROVIDERS[item];
      if (isCovered || !provider) continue;
      list.push({ kind: provider, title: null, at: null, must: errand.must, neededBy: item });
    }
  }
  return list;
}
