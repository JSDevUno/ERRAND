import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet } from 'react-native';

import { bestDay, compareDays, type DayOption, formatMinute } from '@/engine';
import { goBack, useItemName, useText, useTrip } from '@/state/hooks';
import { nowMinute, todayDate, useApp } from '@/state/store';
import { needsPlace, toProblem } from '@/trip/trip';
import {
  Body,
  Button,
  Card,
  Missing,
  Notice,
  Row,
  Screen,
  Sign,
  styles as shared,
} from '@/ui/components';
import { shortDay } from '@/ui/format';
import { color } from '@/ui/theme';

export default function Days() {
  const text = useText();
  const itemName = useItemName();
  const open = useTrip();
  const saveTrip = useApp((state) => state.saveTrip);
  const [picked, setPicked] = useState<string | null>(null);

  const days = useMemo<DayOption[]>(() => {
    if (!open?.trip.start || open.trip.stops.some(needsPlace)) return [];
    const problem = toProblem({ ...open.trip, progress: null }, open.context);
    const firstDepartAt = Math.max(problem.departAt, nowMinute());
    return compareDays(problem, todayDate(), 8, firstDepartAt, open.context.lookup);
  }, [open]);
  if (!open) return <Missing />;

  const { trip } = open;
  const words = text.daysScreen;
  const best = bestDay(days);
  const chosen = days.find((day) => day.date === picked) ?? best;

  const noteOf = (day: DayOption): string => {
    if (day.closed.length > 0) return day.holiday ?? words.closed(day.closed.join(', '));
    if (!day.result.ok) {
      const [issue] = day.result.issues;
      return issue?.type === 'missing-item'
        ? text.fix.missing(itemName(issue.item), open.stop(issue.stopId).name)
        : words.impossible;
    }
    return day === best ? words.best : words.works;
  };
  const whyOf = (day: DayOption): string => {
    if (!day.result.ok) return noteOf(day);
    const { plan } = day.result;
    const skipped = plan.skipped.map((id) => open.stop(id).name).join(', ');
    const mustMove = day.date !== trip.date && trip.stops.some((stop) => stop.appointment !== null);
    return [
      words.home(formatMinute(plan.homeAt, true)),
      skipped && words.skips(skipped),
      mustMove && words.moveAppointment,
    ]
      .filter(Boolean)
      .join(' ');
  };

  return (
    <Screen
      title={words.title}
      tint={color.indigo}
      isDark
      footer={
        <Row>
          {days.length > 0 && !best ? (
            <Button label={text.ticket.fix} onPress={() => router.replace(`/fix/${trip.id}`)} />
          ) : null}
          <Button
            label={chosen?.result.ok ? words.use : words.other}
            isDisabled={!chosen?.result.ok}
            tint={color.yellow}
            size={18}
            onPress={() => {
              if (chosen) saveTrip({ ...trip, date: chosen.date });
              goBack();
            }}
          />
        </Row>
      }
    >
      {days.length === 0 ? (
        <Notice>
          {trip.start
            ? text.build.needsPlace(trip.stops.find(needsPlace)?.name ?? '')
            : text.build.pickStart}
        </Notice>
      ) : (
        <Body tint={color.white}>{words.intro}</Body>
      )}
      {days.map((day) => {
        const isPicked = day === chosen;
        const isOpen = day.result.ok;
        const ink = isPicked || isOpen ? color.ink : color.white;
        return (
          <Card
            key={day.date}
            tint={isPicked ? color.yellow : isOpen ? color.white : color.ink}
            style={[styles.day, isPicked && { borderColor: color.white }]}
            isSelected={isPicked}
            onPress={() => setPicked(day.date)}
          >
            <Sign size={18} tint={ink} style={styles.date}>
              {shortDay(day.date, text)}
            </Sign>
            <Body size={15} tint={ink} style={shared.fill}>
              {noteOf(day)}
            </Body>
            {day.result.ok ? <Sign size={18}>{formatMinute(day.result.plan.homeAt)}</Sign> : null}
          </Card>
        );
      })}
      {days.length > 0 && !best ? <Notice>{words.noDay}</Notice> : null}
      {chosen ? (
        <Card>
          <Body size={14} tint={color.darkRed}>
            {words.why}
          </Body>
          <Body>{whyOf(chosen)}</Body>
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  day: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54 },
  date: { width: 88 },
});
