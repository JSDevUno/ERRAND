import { addDays, type IsoDate, type Ride, weekday } from '@/engine';
import type { Text } from '@/i18n';
import type { TripStop } from '@/trip/model';

export const peso = (amount: number): string =>
  `₱${Math.round(amount)
    .toString()
    .replace(/\B(?=(\d{3})+$)/g, ',')}`;

export const shortDay = (date: IsoDate, text: Text): string =>
  `${text.daysShort[weekday(date)]} ${Number(date.slice(8))}`;

export function longDay(date: IsoDate, today: IsoDate, text: Text): string {
  if (date === today) return text.common.today;
  if (date === addDays(today, 1)) return text.common.tomorrow;
  return `${text.days[weekday(date)]}, ${Number(date.slice(8))} ${text.months[Number(date.slice(5, 7)) - 1]}`;
}

export function rideName(ride: Ride, text: Text): string {
  if (ride.type === 'commute') return text.ride.commute;
  if (ride.type === 'motor') return `${text.ride.motor} ${ride.cc}`;
  return ride.plateEnd === null ? text.ride.car : `${text.ride.car} ${ride.plateEnd}`;
}

/** Name of the chosen place, without its street. Empty when the stop already says it. */
export function shopOf({ name, place, isNearby }: TripStop): string {
  if (isNearby || !place) return '';
  const [shop = ''] = place.name.split(', ');
  return name.toLowerCase().includes(shop.toLowerCase()) ? '' : shop;
}
