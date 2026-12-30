import { z } from 'zod';

import { DAY_MINUTES } from '@/engine';

const minute = z.number().int().min(0).max(DAY_MINUTES);
const name = z.string().trim().min(1).max(60);

export const placeSchema = z.object({
  name: z.string().trim().min(1).max(120),
  at: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }),
});
export type Place = z.infer<typeof placeSchema>;

export const rideSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('commute') }),
  z.object({ type: z.literal('motor'), cc: z.number().int().min(50).max(3000) }),
  z.object({ type: z.literal('car'), plateEnd: z.number().int().min(0).max(9).nullable() }),
]);

export const tripStopSchema = z.object({
  id: z.string().min(1).max(64),
  kind: z.string().min(1).max(64),
  name,
  /** Null until chosen, unless `isNearby` says any branch will do. */
  place: placeSchema.nullable(),
  isNearby: z.boolean(),
  hours: z.array(z.object({ open: minute, close: minute }).nullable()).length(7),
  /** Where the hours came from: a usual guess, OpenStreetMap, or the user. */
  hoursFrom: z.enum(['usual', 'map', 'user']),
  phone: z.string().max(40).nullable(),
  closedOnHolidays: z.boolean(),
  duration: z.number().int().min(1).max(720),
  cost: z.number().min(0).max(1_000_000),
  /** False while the price is only a zero nobody has checked. */
  isPriced: z.boolean().default(false),
  must: z.boolean(),
  appointment: minute.nullable(),
  notBefore: minute.nullable(),
  /** What the user does there, such as a renewal. Null until known. */
  service: z.string().max(64).nullable().default(null),
  /** The office needs an appointment and the user has none yet. */
  isUnbooked: z.boolean().default(false),
  needs: z.array(z.string().max(64)).max(20),
  gives: z.array(z.string().max(64)).max(20),
  /** Day the user last confirmed the hours. */
  checkedOn: z.iso.date().nullable(),
  /** Added by the app to get something another stop needs. */
  isAdded: z.boolean(),
});
export type TripStop = z.infer<typeof tripStopSchema>;

const travelledSchema = z.object({
  ride: z.enum(['commute', 'motor', 'car']),
  source: z.enum(['estimate', 'road']),
  /** Real minutes divided by planned minutes. */
  ratio: z.number().positive(),
});

const doneSchema = z.object({
  stopId: z.string(),
  arrivedAt: minute,
  /** When it could begin: after opening, or at the appointment. */
  startedAt: minute.optional(),
  doneAt: minute,
  travelled: travelledSchema.nullable().default(null),
});

const progressShape = {
  /** Time of the last thing that happened. The rest is planned from here. */
  clock: minute,
  at: placeSchema,
  arrivedAt: minute.nullable(),
  /** Stop the user is heading to. New plans keep it first. */
  nextId: z.string().nullable().default(null),
  spent: z.number().min(0),
  done: z.array(doneSchema),
};

export const progressSchema = z.object({
  ...progressShape,
  /** The step before this one, so a wrong tap can be undone. */
  before: z.object(progressShape).nullable().default(null),
});
export type Progress = z.infer<typeof progressSchema>;

export const tripSchema = z.object({
  id: z.string().min(1).max(64),
  name,
  date: z.iso.date(),
  status: z.enum(['planned', 'active', 'done']),
  start: placeSchema.nullable(),
  departAt: minute,
  returnBy: minute,
  /** Null means no limit. */
  budget: z.number().min(0).max(1_000_000).nullable(),
  ride: rideSchema,
  stops: z.array(tripStopSchema).max(20),
  progress: progressSchema.nullable(),
  reminderId: z.string().nullable(),
  createdAt: z.string(),
});
export type Trip = z.infer<typeof tripSchema>;
