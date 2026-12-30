import { z } from 'zod';

/**
 * Shape of `rules.json`. The file can arrive from the internet, so everything is
 * checked, sizes are limited.
 */

/** Goes up when an older app can no longer read the file. */
export const FORMAT = 2;

const clock = z
  .string()
  .regex(/^([01]\d|2[0-4]):[0-5]\d$/)
  .transform((text) => {
    const [hour, minute] = text.split(':').map(Number) as [number, number];
    return Math.min(1440, hour * 60 + minute);
  });
const id = z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/);
const label = z.string().trim().min(1).max(80);
const longLabel = z.string().trim().min(1).max(260);
const bothNames = z.object({ fil: label, en: label });
const date = z.iso.date();
const speed = z.number().min(1).max(150);
const money = z.number().min(0).max(100_000);
const lat = z.number().min(-90).max(90);
const lng = z.number().min(-180).max(180);

const window = z
  .object({ from: clock, until: clock })
  .refine(({ from, until }) => from < until, 'A window must end after it starts');

const driving = z.object({
  cityKmh: speed,
  longKmh: speed,
  expresswayKmh: speed,
  perKm: money,
  tollPerKm: money,
  parkMinutes: z.number().min(0).max(120),
  parkFee: money,
});

export const travelSchema = z.object({
  checkedOn: date.nullable(),
  detour: z.number().min(1).max(3),
  walkKmh: z.number().min(1).max(10),
  walkMaxKm: z.number().min(0).max(5),
  nearbyMinutes: z.number().int().min(1).max(60),
  longTripKm: z.number().min(5).max(300),
  commute: z.object({
    cityKmh: speed,
    longKmh: speed,
    waitMinutes: z.number().min(0).max(120),
    baseFare: money,
    baseKm: z.number().min(0).max(50),
    perKm: money,
  }),
  motor: driving,
  car: driving,
  rush: z.array(window.and(z.object({ slower: z.number().min(1).max(5) }))).max(6),
});

const holiday = z.union([
  z.object({ name: label, date }),
  z.object({ name: label, yearly: z.string().regex(/^\d{2}-\d{2}$/) }),
  z.object({ name: label, easter: z.number().int().min(-60).max(60) }),
  z.object({
    name: label,
    lastWeekday: z.object({
      month: z.number().int().min(1).max(12),
      weekday: z.number().int().min(0).max(6),
    }),
  }),
]);

const weeklyHours = z
  .object({
    days: z.array(z.number().int().min(0).max(6)).min(1).max(7),
    open: clock,
    close: clock,
  })
  .refine(({ open, close }) => open < close, 'Must close after it opens')
  .transform(({ days, open, close }) =>
    Array.from({ length: 7 }, (_, day) => (days.includes(day) ? { open, close } : null)),
  );

/** Opened in the browser, so only secure addresses are allowed. */
const link = z
  .string()
  .max(300)
  // Checked as text, because `z.url` needs the browser's URL reader, which phones may lack.
  .regex(/^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i, 'Must be a secure web address');

/** One thing people do at an office, with what its official site asks for. */
const serviceSchema = z.object({
  id,
  name: bothNames,
  cost: money.nullable().default(null),
  /** Items A* can plan around. The checklist is what the user reads. */
  needs: z.array(id).max(10),
  gives: z.array(id).max(10),
  /** Where to book. Left out when no appointment is needed. */
  booking: link.optional(),
  checklist: z
    .array(z.object({ text: z.object({ fil: longLabel, en: longLabel }), item: id.optional() }))
    .min(1)
    .max(12),
  note: z.object({ fil: longLabel, en: longLabel }).optional(),
  source: link.optional(),
  /** Day someone last compared this with the official site. Null means never. */
  checkedOn: date.nullable(),
});

const kindSchema = z.object({
  id,
  name: bothNames,
  minutes: z.number().int().min(1).max(720),
  hours: weeklyHours,
  /** Null when not known. The app says so instead of showing zero. */
  cost: money.nullable().default(null),
  /** Closed on holidays. */
  isOffice: z.boolean().default(false),
  /** Any branch nearby will do, so no exact place is needed. */
  isNearby: z.boolean().default(false),
  isFree: z.boolean().default(false),
  isMeal: z.boolean().default(false),
  needs: z.array(id).max(10),
  gives: z.array(id).max(10),
  services: z.array(serviceSchema).max(8).default([]),
  checkedOn: date.nullable(),
});

const itemSchema = z.object({
  id,
  name: bothNames,
  /** Still yours after the trip. Cash is not, because it gets spent. */
  keeps: z.boolean(),
  /** Kind of stop where it can be obtained. */
  from: id.optional(),
});

/** Something people go somewhere for, and which map categories count as it. */
const interestSchema = z.object({
  id,
  name: bothNames,
  /** Kind of stop a chosen place becomes. */
  kind: id,
  minutes: z.number().int().min(1).max(720).optional(),
  /** Shown without being asked for. Others show only when well known. */
  isUsual: z.boolean(),
  /** Map categories, by their OpenStreetMap names. The AI is told them too. */
  presets: z.array(z.string().max(60)).max(40),
  /** Listed only when they have an encyclopedia page. */
  ifKnown: z.array(z.string().max(60)).max(40),
});

/** What a sentence means, as the AI says it. Parts that were not said stay empty. */
export const answerSchema = z.object({
  errands: z
    .array(z.object({ words: z.string(), kind: z.string(), name: z.string().default('') }))
    .default([]),
  explore: z
    .object({ place: z.string(), likes: z.array(z.string()).default([]) })
    .default({ place: '', likes: [] }),
  has: z.array(z.string()).default([]),
  ride: z.string().default(''),
});

export const rulesSchema = z
  .object({
    format: z.literal(FORMAT),
    /** Goes up by one with every change. Phones keep the highest. */
    revision: z.number().int().min(1),
    updated: date,
    planning: z.object({
      departAt: clock,
      returnBy: clock,
      /** From this time on, a trip with no day given is for tomorrow. */
      tomorrowFrom: clock,
      lastRideHome: clock,
      appointmentBuffer: z.number().int().min(0).max(120),
      lostWhenClosed: z.number().int().min(0).max(120),
      comeBackAfter: z.number().int().min(5).max(480),
      remindBefore: z.number().int().min(0).max(240),
      /** Office details older than this are shown as old. */
      recheckAfterDays: z.number().int().min(7).max(1000),
    }),
    /** The weekly list of places also reads this part. See docs/RULES.md. */
    explore: z.object({
      refreshDays: z.number().int().min(1).max(365),
      /** With fewer places than this, the app also offers Google Maps. */
      few: z.number().int().min(0).max(100),
      interests: z.array(interestSchema).min(1).max(30),
    }),
    travel: travelSchema,
    vehicle: z.object({
      expresswayMinCc: z.number().int().min(1).max(3000),
      usualCc: z.number().int().min(50).max(3000),
      engines: z.array(z.number().int().min(50).max(3000)).min(1).max(40),
      coding: z.object({
        source: label,
        checkedOn: date,
        windows: z.array(window).max(4),
        /** Weekday (0 is Sunday) to the last plate digits it applies to. */
        digits: z.record(z.string().regex(/^[0-6]$/), z.array(z.number().int().min(0).max(9))),
      }),
    }),
    holidays: z.object({
      source: z.string().max(200),
      checkedOn: date,
      list: z.array(holiday).max(400),
    }),
    /** Sample sentences that show the AI how to answer. */
    examples: z
      .array(
        z.object({
          text: z.string().max(200),
          answer: answerSchema,
        }),
      )
      .max(6)
      .default([]),
    items: z.array(itemSchema).min(1).max(100),
    meals: z
      .array(window.and(z.object({ name: bothNames, isUsual: z.boolean().default(false) })))
      .max(6),
    kinds: z.array(kindSchema).min(1).max(150),
    branches: z
      .array(z.object({ kind: id, name: label, lat, lng, hours: weeklyHours.optional() }))
      .max(500),
    areas: z.array(z.object({ name: label, lat, lng })).max(200),
  })
  .superRefine((rules, context) => {
    const kinds = new Set(rules.kinds.map((kind) => kind.id));
    const items = new Set(rules.items.map((item) => item.id));
    const fail = (message: string) => context.addIssue({ code: 'custom', message });

    if (kinds.size !== rules.kinds.length) fail('Two kinds share an id');
    if (items.size !== rules.items.length) fail('Two items share an id');
    if (!kinds.has(OTHER)) fail(`The kind "${OTHER}" is required`);
    for (const kind of rules.kinds) {
      const listed = kind.services.flatMap((service) => [
        ...service.needs,
        ...service.gives,
        ...service.checklist.flatMap((line) => line.item ?? []),
      ]);
      for (const item of [...kind.needs, ...kind.gives, ...listed]) {
        if (!items.has(item)) fail(`${kind.id} uses an unknown item: ${item}`);
      }
    }
    for (const item of rules.items) {
      const source = rules.kinds.find((kind) => kind.id === item.from);
      if (item.from && !source?.gives.includes(item.id))
        fail(`${item.from} does not give ${item.id}`);
    }
    for (const interest of rules.explore.interests) {
      if (!kinds.has(interest.kind)) fail(`${interest.id} has an unknown kind`);
    }
    for (const branch of rules.branches) {
      if (!kinds.has(branch.kind)) fail(`${branch.name} has an unknown kind`);
    }
  });

/** The kind used for any place the rules do not describe. */
export const OTHER = 'other';
/** Chosen at an office when none of its services fit. */
export const OTHER_SERVICE = 'other';

export type BaseRules = z.output<typeof rulesSchema>;
export type Service = z.output<typeof serviceSchema>;
export type Kind = BaseRules['kinds'][number] & {
  /** True when the user taught their own values, which then win over a service. */
  isMine?: boolean;
};
export type Interest = BaseRules['explore']['interests'][number];
export type RuleItem = BaseRules['items'][number];
export type Travel = BaseRules['travel'];
export type RideType = 'commute' | 'motor' | 'car';

/** How much slower or faster this user's real trips are. 1 means as planned. */
export type Pace = Record<'estimate' | 'road', Record<RideType, number>>;

/** The rules in use: the file, plus what this user changed and what trips taught. */
export interface Rules extends BaseRules {
  kinds: Kind[];
  pace: Pace;
}
