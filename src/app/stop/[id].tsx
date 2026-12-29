import { router, useLocalSearchParams } from 'expo-router';
import { Linking, StyleSheet, TextInput, View } from 'react-native';

import { formatMinute, type OpenHours } from '@/engine';
import { placeUrl } from '@/services/googleMaps';
import { goBack, useItemName, useText, useTrip } from '@/state/hooks';
import { todayDate, useApp } from '@/state/store';
import type { TripStop } from '@/trip/model';
import {
  Body,
  Button,
  Card,
  Check,
  Missing,
  Notice,
  Row,
  Screen,
  Sign,
  Stepper,
  styles as shared,
  TimeStepper,
} from '@/ui/components';
import { peso, shortDay } from '@/ui/format';
import { color } from '@/ui/theme';

const NINE_TO_FIVE: OpenHours = { open: 9 * 60, close: 17 * 60 };

export default function Stop() {
  const text = useText();
  const itemName = useItemName();
  const open = useTrip();
  const learned = useApp((state) => state.learned);
  const saveTrip = useApp((state) => state.saveTrip);
  const { stop: stopId } = useLocalSearchParams<{ stop: string }>();
  const stop = open?.trip.stops.find((other) => other.id === stopId);
  if (!open || !stop) return <Missing />;

  const { trip } = open;
  const change = (part: Partial<TripStop>) =>
    saveTrip({ ...trip, stops: trip.stops.map((s) => (s.id === stop.id ? { ...s, ...part } : s)) });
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
      <TextInput
        accessibilityLabel={text.stop.name}
        value={stop.name}
        maxLength={60}
        onChangeText={(name) => name.trim() && change({ name })}
        style={[shared.input, styles.name]}
      />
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
        <Stepper
          label={text.stop.cost}
          value={peso(stop.cost)}
          onLess={() => change({ cost: Math.max(0, stop.cost - 50) })}
          onMore={() => change({ cost: stop.cost + 50 })}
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
            <Body size={14} align="center">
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
        <Card tint={color.pink} style={shared.fill}>
          <Body size={15}>{text.stop.needs}</Body>
          <Sign size={16}>{listOf(stop.needs)}</Sign>
        </Card>
        <Card tint={color.yellow} style={shared.fill}>
          <Body size={15}>{text.stop.gives}</Body>
          <Sign size={16}>{listOf(stop.gives)}</Sign>
        </Card>
      </Row>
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
  name: { fontSize: 22 },
  week: { flexDirection: 'row', gap: 4 },
  day: { flex: 1, minHeight: 48, justifyContent: 'center', paddingHorizontal: 0 },
});
