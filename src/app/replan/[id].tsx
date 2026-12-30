import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { formatMinute, recover, type Recovery } from '@/engine';
import { goBack, type OpenTrip, useText, useTrip } from '@/state/hooks';
import { nowMinute, useApp } from '@/state/store';
import { otherBranches } from '@/trip/planB';
import { usedPlaces } from '@/trip/places';
import { applyRecovery, settle, toProblem } from '@/trip/trip';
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
import { color } from '@/ui/theme';

export default function ReplanRoute() {
  const open = useTrip();
  const { stop } = useLocalSearchParams<{ stop: string }>();
  const isKnown = open?.trip.progress && open.trip.stops.some((other) => other.id === stop);
  return isKnown ? <Replan open={open} stopId={stop} /> : <Missing />;
}

function Replan({ open, stopId }: { open: OpenTrip; stopId: string }) {
  const text = useText();
  const words = text.replan;
  const { trip, context, result } = open;
  const saveTrip = useApp((state) => state.saveTrip);
  const trips = useApp((state) => state.trips);
  const [now] = useState(nowMinute);
  const [index, setIndex] = useState(0);
  const stop = open.stop(stopId);

  /** The user is standing at the closed place, so the rest starts here and now. */
  const here = useMemo(() => {
    if (!trip.progress) return trip;
    const at = stop.isNearby || !stop.place ? trip.progress.at : stop.place;
    return {
      ...trip,
      progress: {
        ...trip.progress,
        clock: Math.max(now, trip.progress.clock),
        at,
        arrivedAt: null,
        nextId: null,
      },
    };
  }, [trip, stop, now]);
  const options = useMemo(
    () =>
      recover(
        toProblem(here, context),
        stopId,
        otherBranches(here, stop, context.rules, usedPlaces(trips)),
        context.lookup,
      ),
    [here, context, stopId, stop, trips],
  );
  const option = options[index % Math.max(1, options.length)];
  const oldHome = result?.ok ? result.plan.homeAt : null;

  const describe = (recovery: Recovery): string => {
    if (recovery.type === 'branch') return words.branch(recovery.branch.name);
    return recovery.type === 'return'
      ? words.return(formatMinute(recovery.notBefore, true))
      : words.skip;
  };

  return (
    <Screen
      title={words.title}
      tint={color.green}
      footer={
        <>
          <Row>
            <Button
              label={words.find}
              size={15}
              onPress={() => {
                saveTrip(here);
                router.replace(`/place/${trip.id}?for=${stopId}`);
              }}
            />
            {options.length > 1 ? (
              <Button label={words.other} size={15} onPress={() => setIndex(index + 1)} />
            ) : null}
          </Row>
          {option ? (
            <Row>
              <Button
                label={words.follow}
                tint={color.ink}
                labelTint={color.white}
                size={19}
                onPress={() => {
                  saveTrip(settle(applyRecovery(here, stopId, option), { ...context, now }));
                  goBack();
                }}
              />
            </Row>
          ) : null}
        </>
      }
    >
      <Card tint={color.chrome}>
        <Sign size={19} style={styles.crossed}>
          {stop.place?.name ?? stop.name}
        </Sign>
        <Body size={15}>{words.failed(formatMinute(now, true))}</Body>
      </Card>
      {option ? (
        <>
          <View>
            <Body>
              {oldHome !== null && option.plan.homeAt <= oldHome ? words.still : words.home}
            </Body>
            <Sign size={60}>{formatMinute(option.plan.homeAt)}</Sign>
            <Body>{describe(option)}</Body>
          </View>
          {option.plan.visits.map((visit) => {
            const wait = visit.startAt - visit.arriveAt;
            const facts = [
              text.minutes(open.stop(visit.stopId).duration),
              wait >= 10 && text.ticket.wait(text.minutes(wait)),
            ].filter(Boolean);
            return (
              <Card
                key={visit.stopId}
                tint={visit.stopId === stopId ? color.yellow : color.white}
                style={styles.visit}
              >
                <Sign size={18} style={styles.time}>
                  {formatMinute(visit.arriveAt)}
                </Sign>
                <View style={shared.fill}>
                  <Sign size={18}>{open.stop(visit.stopId).name}</Sign>
                  <Body size={15}>{facts.join(', ')}</Body>
                </View>
              </Card>
            );
          })}
          {option.plan.skipped.map((id) => (
            <Body key={id}>{text.ticket.skipped(open.stop(id).name)}</Body>
          ))}
        </>
      ) : (
        <Notice>{words.none}</Notice>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  crossed: { textDecorationLine: 'line-through', textDecorationColor: color.red },
  visit: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  time: { minWidth: 66, flexShrink: 0 },
});
