import type { Rules } from '@/rules/schema';

/** Minutes after midnight, local time. */
export type Minute = number;

/** Calendar day as YYYY-MM-DD, local time. */
export type IsoDate = string;

export interface LatLng {
  lat: number;
  lng: number;
}

export type Ride =
  | { type: 'commute' }
  /** `cc` is the engine size printed on the OR/CR. */
  | { type: 'motor'; cc: number }
  /** `plateEnd` is the last digit of the plate, or null when not given. */
  | { type: 'car'; plateEnd: number | null };

export interface OpenHours {
  open: Minute;
  close: Minute;
}

/** Index 0 is Sunday. `null` means closed that day. */
export type WeeklyHours = readonly (OpenHours | null)[];

export interface Stop {
  id: string;
  name: string;
  /** Null means "anywhere nearby", such as a meal or an ATM. */
  at: LatLng | null;
  hours: WeeklyHours;
  closedOnHolidays: boolean;
  duration: Minute;
  cost: number;
  must: boolean;
  /** Exact appointment. Arriving later than this is a failure. */
  appointment: Minute | null;
  /** Do not start before this time. Used for "come back later". */
  notBefore: Minute | null;
  needs: readonly string[];
  gives: readonly string[];
}

export interface Problem {
  rules: Rules;
  date: IsoDate;
  start: LatLng;
  end: LatLng;
  departAt: Minute;
  returnBy: Minute;
  /** Last trip home for commuters. Ignored for other rides. */
  lastRideHome: Minute;
  budget: number;
  ride: Ride;
  stops: readonly Stop[];
  held: readonly string[];
  /** Stop the user is already heading to. It must stay first. */
  nextId?: string | null;
}

export interface Visit {
  stopId: string;
  leaveAt: Minute;
  arriveAt: Minute;
  startAt: Minute;
  endAt: Minute;
  travelCost: number;
  /** Minutes this visit can slip before its own deadline is missed. */
  slack: Minute;
}

/** One attempt made by A*, kept so the app can explain the answer. */
export interface Attempt {
  stopId: string;
  position: number;
  /** Best possible time home if this attempt is followed. */
  estimate: Minute;
  won: boolean;
}

export interface Plan {
  visits: Visit[];
  homeLeaveAt: Minute;
  homeAt: Minute;
  homeTravelCost: number;
  travelCost: number;
  totalCost: number;
  skipped: string[];
  latestDeparture: Minute;
  expanded: number;
  attempts: Attempt[];
}

export type Issue =
  | { type: 'missing-item'; stopId: string; item: string }
  | { type: 'closed'; stopId: string; holiday: string | null }
  | { type: 'appointment-past'; stopId: string }
  | { type: 'appointment-closed'; stopId: string }
  | { type: 'too-many-stops'; max: number };

export type PlanResult =
  /** `isLate`: only possible by going past the return time or the budget. */
  { ok: true; plan: Plan; isLate?: boolean } | { ok: false; issues: Issue[] };
