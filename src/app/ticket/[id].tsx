import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { formatMinute, type Plan } from '@/engine';
import { cancelReminder, remind } from '@/services/reminders';
import { type OpenTrip, useItemName, useOnlineDetails, useText, useTrip } from '@/state/hooks';
import { todayDate, useApp } from '@/state/store';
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
  TicketEdge,
} from '@/ui/components';
import { unbookedStops } from '@/trip/trip';
import { longDay, peso, rideName, shopOf } from '@/ui/format';
import { color } from '@/ui/theme';

export default function TicketRoute() {
  const open = useTrip();
  return open ? <Ticket open={open} /> : <Missing />;
}

function Ticket({ open }: { open: OpenTrip }) {
  const text = useText();
  const words = text.ticket;
  const { trip, result } = open;
  const accuracy = useOnlineDetails(open);
  const today = useApp((state) => state.today);
  const isPast = trip.status === 'planned' && trip.date < today;
  const pastDay = isPast ? (
    <Card tint={color.yellow} onPress={() => router.push(`/days/${trip.id}`)}>
      <Body>{text.notices.pastDay}</Body>
    </Card>
  ) : null;
  const to = (path: 'map' | 'why' | 'before' | 'fix' | 'build') => () =>
    router.push(`/${path}/${trip.id}`);

  if (!result?.ok) {
    const isIncomplete = result === null;
    return (
      <Screen
        title={words.title}
        tint={color.red}
        isDark
        footer={
          <Row>
            <Button label={words.edit} onPress={to('build')} />
            {isIncomplete ? null : (
              <Button
                label={words.fix}
                onPress={to('fix')}
                tint={color.yellow}
                grow={1.4}
                size={19}
              />
            )}
          </Row>
        }
      >
        {pastDay}
        <Card>
          <Sign size={24} tint={color.red}>
            {isIncomplete ? text.home.unfinished : words.impossible}
          </Sign>
          {isIncomplete ? null : <Body>{words.seeWhy}</Body>}
        </Card>
        <Notice>{text.accuracy[accuracy]}</Notice>
      </Screen>
    );
  }

  const unpriced = result.plan.visits
    .map((visit) => open.stop(visit.stopId))
    .filter((stop) => stop.cost === 0 && !stop.isPriced)
    .map((stop) => stop.name);

  return (
    <Screen
      title={words.title}
      tint={color.red}
      isDark
      footer={
        <Row>
          <Button label={words.map} onPress={to('map')} size={15} />
          <Button label={words.why} onPress={to('why')} size={15} />
          <Button label={words.go} onPress={to('before')} tint={color.yellow} grow={1.5} />
        </Row>
      }
    >
      {pastDay}
      {unbookedStops(trip, open.context).map((stop) => (
        <Card key={stop.id} tint={color.yellow} onPress={() => router.push(`/ask/${trip.id}`)}>
          <Body>{text.office.unbooked(stop.name)}</Body>
        </Card>
      ))}
      <Punched open={open} plan={result.plan} />
      {unpriced.length > 0 ? <Notice>{words.noPrice(unpriced.join(', '))}</Notice> : null}
      {result.plan.skipped.map((id) => (
        <Card key={id} style={styles.skipped}>
          <Body style={shared.fill}>{words.skipped(open.stop(id).name)}</Body>
          <Button
            label={words.fix}
            size={15}
            tint={color.yellow}
            grow={0.6}
            onPress={() => router.push(`/fix/${trip.id}?stop=${id}`)}
          />
        </Card>
      ))}
      <Notice>{text.accuracy[accuracy]}</Notice>
      <Row>
        <Button label={words.edit} onPress={to('build')} size={15} />
        <Reminder open={open} plan={result.plan} />
      </Row>
    </Screen>
  );
}

function Punched({ open, plan }: { open: OpenTrip; plan: Plan }) {
  const text = useText();
  const itemName = useItemName();
  const words = text.ticket;
  const { trip } = open;
  return (
    <View>
      <TicketEdge behind={color.red} isTop />
      <View style={styles.ticket}>
        <Body size={15}>
          {`${longDay(trip.date, todayDate(), text)}, ${trip.start?.name ?? ''} ${formatMinute(trip.departAt)}, ${rideName(trip.ride, text)}`}
        </Body>
        <View style={styles.top}>
          <Sign size={34} numberOfLines={1} adjustsFontSizeToFit style={shared.fill}>
            {trip.name}
          </Sign>
          <View>
            <Body size={15} align="right">
              {words.home}
            </Body>
            <Sign size={24}>{formatMinute(plan.homeAt)}</Sign>
          </View>
        </View>
        {plan.visits.length === 0 ? <Body>{words.empty}</Body> : null}
        {plan.visits.map((visit) => {
          const stop = open.stop(visit.stopId);
          const wait = visit.startAt - visit.arriveAt;
          const facts = [
            shopOf(stop),
            text.minutes(stop.duration),
            stop.cost > 0 && peso(stop.cost),
            stop.appointment === null
              ? wait >= 10 && words.wait(text.minutes(wait))
              : `${text.go.appointment} ${formatMinute(stop.appointment, true)}, ${words.slack(text.minutes(visit.slack))}`,
          ].filter(Boolean);
          return (
            <View key={visit.stopId} style={styles.visit}>
              <Sign size={19} style={styles.time}>
                {formatMinute(visit.arriveAt)}
              </Sign>
              <View style={shared.fill}>
                <Sign size={19}>{stop.name}</Sign>
                <Body size={15}>{facts.join(', ')}</Body>
                {stop.gives.length > 0 ? (
                  <Body size={14}>
                    {stop.gives.map((item) => `+ ${itemName(item)}`).join(', ')}
                  </Body>
                ) : null}
              </View>
            </View>
          );
        })}
        <View style={styles.total}>
          <Body
            size={15}
            style={shared.fill}
          >{`${words[trip.ride.type]} ${peso(plan.travelCost)}`}</Body>
          <Body size={17}>{`${words.total} ${peso(plan.totalCost)}`}</Body>
        </View>
      </View>
      <TicketEdge behind={color.red} />
    </View>
  );
}

function Reminder({ open: { trip }, plan }: { open: OpenTrip; plan: Plan }) {
  const text = useText();
  const words = text.ticket;
  const saveTrip = useApp((state) => state.saveTrip);
  const remindBefore = useApp((state) => state.rules.planning.remindBefore);
  const [hasFailed, setFailed] = useState(false);

  const toggle = async () => {
    if (trip.reminderId) {
      await cancelReminder(trip.reminderId);
      return saveTrip({ ...trip, reminderId: null });
    }
    const [year, month, day] = trip.date.split('-').map(Number) as [number, number, number];
    const leaveAt = plan.visits[0]?.leaveAt ?? trip.departAt;
    const at = new Date(year, month - 1, day, 0, leaveAt - remindBefore);
    const id = await remind(trip.name, words.reminderBody(formatMinute(leaveAt, true)), at);
    setFailed(id === null);
    if (id) saveTrip({ ...trip, reminderId: id });
  };

  return (
    <Button
      label={hasFailed ? words.noRemind : trip.reminderId ? words.reminded : words.remind}
      size={hasFailed ? 12 : 15}
      tint={trip.reminderId ? color.green : color.white}
      onPress={() => void toggle()}
    />
  );
}

const styles = StyleSheet.create({
  ticket: { paddingHorizontal: 14, paddingVertical: 6, backgroundColor: color.pink },
  top: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, paddingBottom: 8 },
  visit: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderTopWidth: 2,
    borderStyle: 'dashed',
    borderColor: color.ink,
  },
  time: { minWidth: 66, flexShrink: 0 },
  total: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 10,
    borderTopWidth: 3,
    borderColor: color.ink,
  },
  skipped: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
