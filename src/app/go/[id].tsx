import { router } from 'expo-router';
import { useEffect } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { formatMinute } from '@/engine';
import { directionsUrl } from '@/services/googleMaps';
import { say, stopSaying } from '@/services/voice';
import { type OpenTrip, useItemName, useText, useTrip } from '@/state/hooks';
import { nowMinute, useApp } from '@/state/store';
import type { Place } from '@/trip/model';
import { arrive, finishStop, hoursToday, stopTrip } from '@/trip/trip';
import {
  Body,
  Button,
  Card,
  Missing,
  Row,
  Screen,
  Sign,
  styles as shared,
  useConfirm,
} from '@/ui/components';
import { color } from '@/ui/theme';

export default function GoRoute() {
  const open = useTrip();
  if (!open?.trip.progress || !open.trip.start) return <Missing />;
  return <Go open={open} start={open.trip.start} />;
}

function Go({ open, start }: { open: OpenTrip; start: Place }) {
  const text = useText();
  const words = text.go;
  const itemName = useItemName();
  const { trip, result } = open;
  const settings = useApp((state) => state.settings);
  const saveTrip = useApp((state) => state.saveTrip);
  const completeTrip = useApp((state) => state.completeTrip);

  const plan = result?.ok ? result.plan : null;
  const visit = plan?.visits[0];
  const stop = visit && open.stop(visit.stopId);
  const following = plan?.visits[1];
  const hasArrived = trip.progress?.arrivedAt !== null;
  const arriveAt = visit?.arriveAt ?? plan?.homeAt ?? 0;
  const name = stop?.name ?? words.home;

  const { isVoiceOn, language } = settings;
  useEffect(() => {
    if (!isVoiceOn || !plan || hasArrived) return;
    say(words.say(name, formatMinute(arriveAt, true)), language);
    return stopSaying;
    // Speak once per stop, not each time the clock moves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visit?.stopId, isVoiceOn, language]);

  const confirmStop = useConfirm(text.doneScreen.stopAsk, text.doneScreen.stop, () => {
    saveTrip(stopTrip(trip));
    router.dismissTo('/');
  });

  if (!plan) {
    return (
      <Screen
        title={words.title}
        tint={color.yellow}
        footer={
          <Row>
            <Button label={text.doneScreen.stop} onPress={confirmStop.ask} size={15} />
            <Button
              label={text.ticket.fix}
              tint={color.red}
              labelTint={color.white}
              onPress={() => router.push(`/fix/${trip.id}`)}
            />
          </Row>
        }
      >
        <Card>
          <Sign size={26} tint={color.red}>
            {words.broken}
          </Sign>
          <Body>{text.ticket.seeWhy}</Body>
        </Card>
        {confirmStop.dialog}
      </Screen>
    );
  }

  const openMaps = () => {
    const target = stop
      ? (stop.place?.at ?? `${stop.name} ${trip.progress?.at.name ?? ''}`)
      : start.at;
    void Linking.openURL(directionsUrl(target, trip.ride));
  };
  const finish = () => {
    if (!stop) {
      completeTrip(trip);
      router.dismissTo('/');
      return router.push(`/done/${trip.id}`);
    }
    if (hasArrived) saveTrip(finishStop(trip, stop.id, plan, nowMinute()));
    else saveTrip(arrive(trip, nowMinute()));
  };
  const note = stop
    ? [
        visit.startAt - visit.arriveAt >= 5 && words.wait(formatMinute(visit.startAt, true)),
        stop.needs.length > 0 && words.bring(stop.needs.map(itemName).join(', ')),
        stop.gives.length > 0 && words.get(stop.gives.map(itemName).join(', ')),
        words.enjoy(text.minutes(stop.duration)),
      ]
        .filter(Boolean)
        .join(' ')
    : words.headHome;
  const closing = stop
    ? stop.appointment === null
      ? { label: words.closes, time: hoursToday(stop, trip.date)?.close ?? 0 }
      : { label: words.appointment, time: stop.appointment }
    : trip.ride.type === 'commute'
      ? { label: words.last, time: settings.lastRideHome }
      : { label: words.homeBy, time: trip.returnBy };
  const isCommute = trip.ride.type === 'commute';

  return (
    <Screen
      title={words.title}
      tint={color.yellow}
      footer={
        <>
          <Row>
            <Button label={text.map.google} onPress={openMaps} size={15} />
            <Button
              label={isCommute && stop ? text.map.rides : text.ticket.map}
              onPress={() =>
                router.push(isCommute && stop ? `/rides/${trip.id}` : `/map/${trip.id}`)
              }
              size={15}
            />
          </Row>
          <Row>
            <Button
              label={words.problem}
              onPress={() => router.push(`/problem/${trip.id}`)}
              tint={color.red}
              labelTint={color.white}
              size={16}
            />
            <Button
              label={!stop ? words.atHome : hasArrived ? words.done : words.arrived}
              onPress={finish}
              tint={hasArrived || !stop ? color.green : color.ink}
              labelTint={hasArrived || !stop ? color.ink : color.white}
              size={16}
            />
          </Row>
        </>
      }
    >
      <View
        style={styles.steps}
        accessibilityLabel={`${trip.progress?.done.length ?? 0} / ${trip.stops.length}`}
      >
        {(trip.progress?.done ?? []).map(({ stopId }) => (
          <Step key={stopId} name={open.stop(stopId).name} isDone />
        ))}
        {plan.visits.map(({ stopId }) => (
          <Step key={stopId} name={open.stop(stopId).name} />
        ))}
      </View>
      <View style={styles.board}>
        <Body>{hasArrived && stop ? words.at : words.to}</Body>
        <Sign size={56} tint={color.red} numberOfLines={2} adjustsFontSizeToFit>
          {name}
        </Sign>
        <Body>
          {stop ? (stop.isNearby ? text.common.nearby : (stop.place?.name ?? '')) : start.name}
        </Body>
      </View>
      <Row>
        <View style={shared.fill}>
          <Body size={16}>{words.arrive}</Body>
          <Sign size={36}>{formatMinute(arriveAt)}</Sign>
        </View>
        <View style={shared.fill}>
          <Body size={16}>{closing.label}</Body>
          <Sign size={36}>{closing.time === 1440 ? '24/7' : formatMinute(closing.time)}</Sign>
        </View>
      </Row>
      <Body size={18}>{note}</Body>
      {stop ? (
        <Card tint={color.green} style={styles.next}>
          <View style={shared.fill}>
            <Body size={15}>{words.next}</Body>
            <Sign size={19}>{following ? open.stop(following.stopId).name : words.home}</Sign>
          </View>
          <Sign size={19}>{formatMinute(following?.arriveAt ?? plan.homeAt)}</Sign>
        </Card>
      ) : null}
      <Row>
        <Button
          label={text.doneScreen.stop}
          onPress={confirmStop.ask}
          size={14}
          tint={color.chrome}
        />
      </Row>
      {confirmStop.dialog}
    </Screen>
  );
}

const Step = ({ name, isDone = false }: { name: string; isDone?: boolean }) => (
  <View style={styles.step}>
    <View style={[styles.hole, isDone && { backgroundColor: color.ink }]} />
    <Body size={12} align="center" numberOfLines={1}>
      {name}
    </Body>
  </View>
);

const styles = StyleSheet.create({
  steps: {
    flexDirection: 'row',
    paddingVertical: 10,
    paddingHorizontal: 4,
    backgroundColor: color.pink,
    borderWidth: 3,
    borderColor: color.ink,
  },
  step: { flex: 1, alignItems: 'center', gap: 4 },
  hole: { width: 22, height: 22, borderRadius: 11, borderWidth: 3, borderColor: color.ink },
  board: {
    marginVertical: 8,
    padding: 16,
    backgroundColor: color.white,
    borderWidth: 5,
    borderColor: color.ink,
    transform: [{ rotate: '-1.2deg' }],
  },
  next: { flexDirection: 'row', alignItems: 'center' },
});
