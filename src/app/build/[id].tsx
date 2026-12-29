import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Errands } from '@/language/errands';
import { useItemName, useText, useTrip, openFromHome } from '@/state/hooks';
import { todayDate, tripDefaults, useApp } from '@/state/store';
import type { Trip } from '@/trip/model';
import { createTrip, needsPlace, officeQuestions } from '@/trip/trip';
import {
  Body,
  AmountField,
  Button,
  Card,
  Missing,
  NameField,
  Row,
  Screen,
  Sign,
  styles as shared,
  TimeStepper,
  useConfirm,
} from '@/ui/components';
import { longDay, rideName } from '@/ui/format';
import { color } from '@/ui/theme';

const NOTHING: Errands = {
  errands: [],
  has: [],
  dayOffset: null,
  weekday: null,
  departAt: null,
  returnBy: null,
  budget: null,
  ride: null,
};

export default function BuildRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return id === 'new' ? <NewTrip /> : <Build />;
}

/** Makes an empty trip, then opens it, so every change is saved as it happens. */
function NewTrip() {
  const saveTrip = useApp((state) => state.saveTrip);
  const isMade = useRef(false);
  useEffect(() => {
    if (isMade.current) return;
    isMade.current = true;
    // Reuse one that was opened and left empty, so they do not pile up.
    const empty = useApp.getState().trips.find((other) => other.stops.length === 0);
    const trip = { ...createTrip(NOTHING, tripDefaults()), ...(empty ? { id: empty.id } : {}) };
    saveTrip(trip);
    router.replace(`/build/${trip.id}`);
  }, [saveTrip]);
  return null;
}

function Build() {
  const text = useText();
  const itemName = useItemName();
  const open = useTrip();
  const saveTrip = useApp((state) => state.saveTrip);
  const deleteTrip = useApp((state) => state.deleteTrip);
  const confirm = useConfirm(text.build.deleteAsk, text.build.delete, () => {
    if (open) deleteTrip(open.trip);
    router.dismissTo('/');
  });
  if (!open) return <Missing />;

  const { trip } = open;
  const isActive = trip.status === 'active';
  const change = (part: Partial<Trip>) => saveTrip({ ...trip, ...part });
  const unplaced = trip.stops.find(needsPlace);
  const blocker = !trip.start
    ? text.build.pickStart
    : trip.stops.length === 0
      ? text.build.needsStops
      : unplaced
        ? text.build.needsPlace(unplaced.name)
        : null;

  const solve = () => {
    if (!trip.start) router.push(`/place/${trip.id}?for=start`);
    else if (trip.stops.length === 0) router.push(`/add/${trip.id}`);
    else if (unplaced) router.push(`/place/${trip.id}?for=${unplaced.id}`);
    else if (isActive) {
      openFromHome(`/go/${trip.id}`);
    } else if (officeQuestions(trip, open.context).length > 0) router.push(`/ask/${trip.id}`);
    else router.push(`/ticket/${trip.id}`);
  };

  return (
    <Screen
      title={text.build.title}
      tint={color.yellow}
      footer={
        <Row>
          <Button
            label={blocker ?? text.build.solve}
            onPress={solve}
            tint={blocker ? color.ink : color.red}
            labelTint={color.white}
            size={blocker ? 16 : 20}
          />
        </Row>
      }
    >
      <NameField label={text.build.name} value={trip.name} onChange={(name) => change({ name })} />
      {isActive ? null : (
        <Card
          onPress={() => router.push(`/place/${trip.id}?for=start`)}
          label={text.build.pickStart}
        >
          <Body size={15}>{text.build.from}</Body>
          <Sign size={18}>{trip.start?.name ?? text.build.pickStart}</Sign>
        </Card>
      )}
      <Row>
        {isActive ? null : (
          <TimeStepper
            label={text.build.from}
            value={trip.departAt}
            max={trip.returnBy - 15}
            onChange={(departAt) => change({ departAt })}
          />
        )}
        <TimeStepper
          label={text.build.returnBy}
          value={trip.returnBy}
          min={trip.departAt + 15}
          onChange={(returnBy) => change({ returnBy })}
        />
      </Row>
      <Row>
        <AmountField
          label={`${text.build.budget}, ₱`}
          value={trip.budget}
          placeholder={text.build.noLimit}
          onChange={(budget) => change({ budget })}
        />
      </Row>
      <Card tint={color.green} style={styles.line} onPress={() => router.push(`/ride/${trip.id}`)}>
        <Body style={shared.fill}>{text.build.ride(rideName(trip.ride, text))}</Body>
        <Body>{text.build.change}</Body>
      </Card>
      {isActive ? null : (
        <Card
          tint={color.green}
          style={styles.line}
          onPress={() => router.push(`/days/${trip.id}`)}
        >
          <Body style={shared.fill}>{longDay(trip.date, todayDate(), text)}</Body>
          <Body>{text.build.day}</Body>
        </Card>
      )}

      {trip.stops.map((stop) => {
        const facts = [
          stop.isNearby ? text.common.nearby : (stop.place?.name ?? text.build.noPlace),
          stop.needs.length > 0 && text.build.needs(stop.needs.map(itemName).join(', ')),
        ].filter(Boolean);
        return (
          <View key={stop.id} style={styles.stop}>
            <Card
              style={styles.stopText}
              label={stop.name}
              onPress={() => router.push(`/stop/${trip.id}?stop=${stop.id}`)}
            >
              <Sign size={19}>{stop.name}</Sign>
              <Body size={15} tint={needsPlace(stop) ? color.darkRed : color.ink}>
                {facts.join('. ')}
              </Body>
            </Card>
            <Card
              tint={stop.must ? color.ink : color.pink}
              style={styles.must}
              label={`${stop.name}: ${stop.must ? text.build.must : text.build.maybe}`}
              onPress={() =>
                change({
                  stops: trip.stops.map((other) =>
                    other.id === stop.id ? { ...other, must: !other.must } : other,
                  ),
                })
              }
            >
              <Body size={15} align="center" tint={stop.must ? color.white : color.ink}>
                {stop.must ? text.build.must : text.build.maybe}
              </Body>
            </Card>
          </View>
        );
      })}
      <Row>
        <Button label={text.build.add} onPress={() => router.push(`/add/${trip.id}`)} />
        <Button label={text.build.delete} onPress={confirm.ask} size={15} />
      </Row>
      {confirm.dialog}
    </Screen>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', gap: 10 },
  stop: { flexDirection: 'row' },
  stopText: { flex: 1, borderRightWidth: 0 },
  must: { width: 92, justifyContent: 'center', paddingHorizontal: 4 },
});
