import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Linking, StyleSheet } from 'react-native';

import { formatMinute, type Plan } from '@/engine';
import { placeUrl } from '@/services/googleMaps';
import {
  atThisMoment,
  type OpenTrip,
  useItemName,
  useText,
  useTrip,
  openFromHome,
} from '@/state/hooks';
import { useApp } from '@/state/store';
import { usedPlaces } from '@/trip/places';
import { makePlanB } from '@/trip/planB';
import { startTrip } from '@/trip/trip';
import {
  Body,
  Button,
  Card,
  Check,
  Missing,
  NoPlan,
  Row,
  Screen,
  Sign,
  styles as shared,
  useConfirm,
} from '@/ui/components';
import { longDay, peso } from '@/ui/format';
import { color } from '@/ui/theme';

export default function BeforeRoute() {
  const open = useTrip();
  if (!open) return <Missing />;
  if (!open.result?.ok) {
    return <NoPlan tripId={open.trip.id} isComplete={open.result !== null} />;
  }
  return <Before open={open} plan={open.result.plan} />;
}

function Before({ open, plan }: { open: OpenTrip; plan: Plan }) {
  const text = useText();
  const words = text.before;
  const itemName = useItemName();
  const { trip, context } = open;
  const saveTrip = useApp((state) => state.saveTrip);
  const trips = useApp((state) => state.trips);
  const today = useApp((state) => state.today);
  const running = trips.find((other) => other.status === 'active' && other.id !== trip.id);
  const [ticked, setTicked] = useState<readonly string[]>([]);
  const planB = useMemo(
    () => makePlanB(trip, plan, context, usedPlaces(trips)),
    [trip, plan, context, trips],
  );

  const stops = plan.visits.map((visit) => open.stop(visit.stopId));
  const gained = new Set(stops.flatMap((stop) => stop.gives));
  const toBring = [...new Set(stops.flatMap((stop) => stop.needs))].filter(
    (item) => !gained.has(item),
  );
  const unchecked = stops.filter((stop) => !stop.isNearby && !stop.checkedOn).slice(0, 3);
  const ids = [
    ...(plan.totalCost > 0 ? ['cash-total'] : []),
    ...toBring,
    ...unchecked.map((stop) => stop.id),
  ];
  const left = ids.filter((id) => !ticked.includes(id)).length;

  const check = (id: string, title: string, note: string) => (
    <Check
      key={id}
      title={title}
      note={note}
      isOn={ticked.includes(id)}
      onPress={() =>
        setTicked(ticked.includes(id) ? ticked.filter((t) => t !== id) : [...ticked, id])
      }
    />
  );
  const start = () => {
    saveTrip(startTrip(trip, atThisMoment(context)));
    openFromHome(`/go/${trip.id}`);
  };
  const confirm = useConfirm(
    text.notices.otherDay(longDay(trip.date, today, text)),
    text.notices.leaveNow,
    start,
  );

  return (
    <Screen
      title={words.title}
      tint={color.yellow}
      footer={
        <Row>
          <Button label={words.share} onPress={() => router.push(`/share/${trip.id}`)} />
          <Button
            label={left > 0 ? words.startMissing(left) : words.start}
            isDisabled={running !== undefined}
            onPress={trip.date === today ? start : confirm.ask}
            tint={color.red}
            labelTint={color.white}
            grow={1.6}
          />
        </Row>
      }
    >
      {confirm.dialog}
      {running ? (
        <Card tint={color.pink} style={styles.running}>
          <Body>{text.notices.otherActive(running.name)}</Body>
          <Row>
            <Button
              label={text.notices.openIt}
              size={15}
              onPress={() => router.replace(`/go/${running.id}`)}
            />
          </Row>
        </Card>
      ) : null}
      <Row style={styles.leave}>
        <Row style={[shared.fill, styles.column]}>
          <Body>{words.leave}</Body>
          <Sign size={52} numberOfLines={1} adjustsFontSizeToFit>
            {formatMinute(plan.visits[0]?.leaveAt ?? trip.departAt)}
          </Sign>
        </Row>
        <Body size={16} align="right" style={styles.latest}>
          {words.latest(formatMinute(plan.latestDeparture, true))}
        </Body>
      </Row>
      {plan.totalCost > 0
        ? check('cash-total', words.cash(peso(plan.totalCost)), words.cashNote)
        : null}
      {toBring.map((item) => {
        const users = stops.filter((stop) => stop.needs.includes(item)).map((stop) => stop.name);
        return check(item, itemName(item), words.for(users.join(', ')));
      })}
      {unchecked.map((stop) => (
        <Row key={stop.id} style={styles.column}>
          {check(
            stop.id,
            words.call(stop.name),
            stop.hoursFrom === 'usual' ? words.callNote : text.doneScreen.fromMap,
          )}
          <Row>
            {stop.phone ? (
              <Button
                label={text.doneScreen.call}
                size={14}
                onPress={() => void Linking.openURL(`tel:${stop.phone}`)}
              />
            ) : null}
            <Button
              label={text.doneScreen.look}
              size={14}
              onPress={() =>
                void Linking.openURL(
                  placeUrl(stop.place?.name ?? stop.name, stop.place?.at ?? null),
                )
              }
            />
          </Row>
        </Row>
      ))}
      {planB ? (
        <Card tint={color.ink} onPress={() => router.push(`/planb/${trip.id}`)}>
          <Sign size={20} tint={color.yellow}>
            {planB.recovery ? words.planB : words.noPlanB}
          </Sign>
          <Body size={16} tint={color.white}>
            {words.planBNote(planB.stop.name)}
          </Body>
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  running: { gap: 8 },
  leave: { alignItems: 'flex-end' },
  column: { flexWrap: 'nowrap', flexDirection: 'column', gap: 4 },
  latest: { flexShrink: 1, maxWidth: 136, paddingBottom: 8 },
});
