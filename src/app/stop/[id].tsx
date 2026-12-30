import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { formatMinute, type OpenHours } from '@/engine';
import { OTHER } from '@/rules/schema';
import { placeUrl } from '@/services/googleMaps';
import { goBack, useItemName, useText, useTrip } from '@/state/hooks';
import { newId, todayDate, useApp } from '@/state/store';
import type { TripStop } from '@/trip/model';
import {
  Body,
  AmountField,
  Button,
  Card,
  Check,
  Missing,
  NameField,
  Notice,
  Row,
  Screen,
  Sign,
  Stepper,
  styles as shared,
  TimeStepper,
} from '@/ui/components';
import { shortDay } from '@/ui/format';
import { OfficeCard } from '@/ui/OfficeCard';
import { color } from '@/ui/theme';

const NINE_TO_FIVE: OpenHours = { open: 9 * 60, close: 17 * 60 };

export default function Stop() {
  const text = useText();
  const itemName = useItemName();
  const open = useTrip();
  const learned = useApp((state) => state.learned);
  const saveMyKind = useApp((state) => state.saveMyKind);
  const [isTaught, setTaught] = useState(false);
  const saveTrip = useApp((state) => state.saveTrip);
  const { stop: stopId } = useLocalSearchParams<{ stop: string }>();
  const stop = open?.trip.stops.find((other) => other.id === stopId);
  if (!open || !stop) return <Missing />;

  const { trip } = open;
  const change = (part: Partial<TripStop>) =>
    saveTrip({ ...trip, stops: trip.stops.map((s) => (s.id === stop.id ? { ...s, ...part } : s)) });
  /** Uses this stop's values for every later stop of the same kind. */
  const teach = () => {
    const isNew = stop.kind === OTHER;
    const id = isNew ? `my-${newId()}` : stop.kind;
    saveMyKind({
      id,
      name: isNew || id.startsWith('my-') ? stop.name : null,
      minutes: stop.duration,
      cost: stop.cost,
      hours: stop.hours,
      isOffice: stop.closedOnHolidays,
      isNearby: stop.isNearby,
      needs: stop.needs,
      gives: stop.gives,
    });
    if (isNew) change({ kind: id });
    setTaught(true);
  };
  const setHours = (hours: TripStop['hours']) => change({ hours, hoursFrom: 'user' });
  const openDay = stop.hours.find((day) => day !== null) ?? NINE_TO_FIVE;
  const usual = learned[stop.kind];
  const listOf = (items: readonly string[]) => items.map(itemName).join(', ') || text.stop.nothing;

  return (
    <Screen
      title={text.stop.title}
      tint={color.green}
      footer={
        <Row>
          <Button
            label={text.stop.done}
            onPress={goBack}
            tint={color.ink}
            labelTint={color.white}
            size={19}
          />
        </Row>
      }
    >
      <NameField
        label={text.stop.name}
        value={stop.name}
        size={22}
        onChange={(name) => change({ name })}
      />
      <OfficeCard trip={trip} stop={stop} />
      <Card onPress={() => router.push(`/place/${trip.id}?for=${stop.id}`)}>
        <Body size={15}>{text.stop.where}</Body>
        <Sign size={17}>
          {stop.isNearby ? text.common.nearby : (stop.place?.name ?? text.build.noPlace)}
        </Sign>
      </Card>

      <Row>
        <Stepper
          label={text.stop.duration}
          value={text.minutes(stop.duration)}
          onLess={() => change({ duration: Math.max(5, stop.duration - 5) })}
          onMore={() => change({ duration: Math.min(720, stop.duration + 5) })}
        />
        <AmountField
          label={`${text.stop.cost}, ₱`}
          value={stop.isPriced || stop.cost > 0 ? stop.cost : null}
          placeholder="?"
          onChange={(cost) => change({ cost: cost ?? 0, isPriced: cost !== null })}
        />
      </Row>
      {usual ? <Body size={15}>{text.stop.usual(text.minutes(usual))}</Body> : null}

      <Check
        title={text.stop.appointment}
        note={stop.appointment === null ? undefined : formatMinute(stop.appointment, true)}
        isOn={stop.appointment !== null}
        onPress={() => change({ appointment: stop.appointment === null ? 14 * 60 : null })}
      />
      {stop.appointment === null ? null : (
        <Row>
          <TimeStepper
            label={text.stop.appointment}
            value={stop.appointment}
            onChange={(appointment) => change({ appointment })}
          />
        </Row>
      )}

      <Row>
        <TimeStepper
          label={text.stop.opens}
          value={openDay.open}
          step={30}
          max={openDay.close - 30}
          onChange={(value) => setHours(stop.hours.map((day) => day && { ...day, open: value }))}
        />
        <TimeStepper
          label={text.stop.closes}
          value={openDay.close}
          step={30}
          min={openDay.open + 30}
          onChange={(value) => setHours(stop.hours.map((day) => day && { ...day, close: value }))}
        />
      </Row>
      <View style={styles.week}>
        {stop.hours.map((day, index) => (
          <Card
            key={index}
            tint={day ? color.yellow : color.chrome}
            style={styles.day}
            label={`${text.days[index]}: ${day ? text.stop.hours : text.stop.closed}`}
            isSelected={day !== null}
            onPress={() =>
              setHours(stop.hours.map((d, i) => (i === index ? (d ? null : openDay) : d)))
            }
          >
            <Body size={12} align="center" maxFontSizeMultiplier={1}>
              {text.daysShort[index]}
            </Body>
          </Card>
        ))}
      </View>
      <Check
        title={text.stop.holidays}
        isOn={stop.closedOnHolidays}
        onPress={() => change({ closedOnHolidays: !stop.closedOnHolidays })}
      />

      <Notice>
        {stop.checkedOn
          ? text.stop.checked(shortDay(stop.checkedOn, text))
          : stop.hoursFrom === 'map'
            ? text.doneScreen.fromMap
            : text.stop.unchecked}
      </Notice>
      <Row>
        <Button
          label={text.doneScreen.look}
          size={15}
          onPress={() =>
            void Linking.openURL(placeUrl(stop.place?.name ?? stop.name, stop.place?.at ?? null))
          }
        />
        {stop.phone ? (
          <Button
            label={text.doneScreen.call}
            size={15}
            onPress={() => void Linking.openURL(`tel:${stop.phone}`)}
          />
        ) : null}
        <Button
          label={text.stop.confirm}
          size={15}
          tint={color.yellow}
          onPress={() => change({ checkedOn: todayDate() })}
        />
      </Row>

      <Row>
        <Card
          tint={color.pink}
          style={shared.field}
          label={`${text.stop.needs}: ${listOf(stop.needs)}`}
          onPress={() => router.push(`/needs/${trip.id}?stop=${stop.id}&side=needs`)}
        >
          <Body size={15}>{text.stop.needs}</Body>
          <Sign size={16}>{listOf(stop.needs)}</Sign>
        </Card>
        <Card
          tint={color.yellow}
          style={shared.field}
          label={`${text.stop.gives}: ${listOf(stop.gives)}`}
          onPress={() => router.push(`/needs/${trip.id}?stop=${stop.id}&side=gives`)}
        >
          <Body size={15}>{text.stop.gives}</Body>
          <Sign size={16}>{listOf(stop.gives)}</Sign>
        </Card>
      </Row>
      <Card style={styles.teach}>
        <Body size={15}>{text.mine.note(stop.name)}</Body>
        <Row>
          <Button
            label={isTaught ? text.mine.saved : text.mine.save}
            size={16}
            tint={isTaught ? color.green : color.yellow}
            onPress={teach}
          />
        </Row>
      </Card>
      <Row>
        <Button
          label={text.stop.delete}
          size={16}
          onPress={() => {
            goBack();
            saveTrip({ ...trip, stops: trip.stops.filter((other) => other.id !== stop.id) });
          }}
        />
      </Row>
    </Screen>
  );
}

const styles = StyleSheet.create({
  teach: { gap: 8 },
  week: { flexDirection: 'row', gap: 4 },
  day: { flex: 1, minHeight: 48, justifyContent: 'center', paddingHorizontal: 0 },
});
