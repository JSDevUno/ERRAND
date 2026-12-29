import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { canUseExpressway, codingWeekday, type Ride } from '@/engine';
import { goBack, useText } from '@/state/hooks';
import { useApp } from '@/state/store';
import {
  Body,
  Button,
  Card,
  Missing,
  Fields,
  Row,
  Screen,
  Sign,
  Stepper,
  TimeStepper,
} from '@/ui/components';
import { color } from '@/ui/theme';

export default function RideScreen() {
  const text = useText();
  const { id } = useLocalSearchParams<{ id: string }>();
  const trip = useApp((state) => state.trips.find((other) => other.id === id));
  const settings = useApp((state) => state.settings);
  const allRules = useApp((state) => state.rules);
  const saveTrip = useApp((state) => state.saveTrip);
  const changeSettings = useApp((state) => state.changeSettings);
  const [ride, setRide] = useState<Ride>(trip?.ride ?? settings.ride);
  if (id !== 'default' && !trip) return <Missing />;

  const words = text.ride;
  const { rules } = words;
  const codingDay =
    ride.type === 'car' && ride.plateEnd !== null ? codingWeekday(ride.plateEnd, allRules) : null;
  const shown =
    ride.type === 'commute'
      ? [rules.last, rules.guess, rules.noCoding]
      : ride.type === 'motor'
        ? [
            canUseExpressway(ride, allRules) ? rules.express : rules.noExpress,
            rules.motorCoding,
            rules.parking,
          ]
        : [ride.plateEnd === null ? rules.askPlate : rules.coding, rules.express, rules.parking];

  const choice = (label: string, isOn: boolean, value: Ride) => (
    <Button
      label={label}
      size={15}
      tint={isOn ? color.red : color.white}
      labelTint={isOn ? color.white : color.ink}
      onPress={() => setRide(value)}
    />
  );
  const stepEngine = (by: number) => {
    if (ride.type !== 'motor') return;
    const { engines } = allRules.vehicle;
    const index = engines.findIndex((cc) => cc >= ride.cc);
    const cc = engines[Math.min(engines.length - 1, Math.max(0, index + by))];
    if (cc) setRide({ type: 'motor', cc });
  };
  const stepPlate = (by: number) => {
    if (ride.type !== 'car') return;
    // One extra step means "no plate digit given".
    const next = ((ride.plateEnd ?? 10) + by + 11) % 11;
    setRide({ type: 'car', plateEnd: next === 10 ? null : next });
  };

  const saveOnce = () => {
    if (trip) saveTrip({ ...trip, ride });
    goBack();
  };
  const saveAlways = () => {
    changeSettings({ ride });
    saveOnce();
  };

  return (
    <Screen
      title={words.title}
      tint={color.green}
      footer={
        trip ? (
          <>
            <Body>{words.when}</Body>
            <Row>
              <Button
                label={words.once}
                onPress={saveOnce}
                tint={color.ink}
                labelTint={color.white}
                grow={1.2}
              />
              <Button label={words.always} onPress={saveAlways} />
            </Row>
          </>
        ) : (
          <Row>
            <Button
              label={words.save}
              onPress={saveAlways}
              tint={color.ink}
              labelTint={color.white}
              size={19}
            />
          </Row>
        )
      }
    >
      <Row>
        {choice(words.commute, ride.type === 'commute', { type: 'commute' })}
        {choice(words.motor, ride.type === 'motor', {
          type: 'motor',
          cc: allRules.vehicle.usualCc,
        })}
        {choice(words.car, ride.type === 'car', { type: 'car', plateEnd: null })}
      </Row>
      <View style={styles.plate}>
        <Sign size={42} numberOfLines={1} adjustsFontSizeToFit>
          {ride.type === 'commute'
            ? words.commute
            : ride.type === 'motor'
              ? `${ride.cc} cc`
              : ride.plateEnd === null
                ? words.car
                : `??? ${ride.plateEnd}`}
        </Sign>
        <Body size={16} align="center">
          {ride.type === 'commute'
            ? words.commuteSub
            : ride.type === 'motor'
              ? canUseExpressway(ride, allRules)
                ? words.motorYes
                : words.motorNo
              : words.carSub(codingDay == null ? null : (text.days[codingDay] ?? null))}
        </Body>
      </View>
      <Fields>
        {ride.type === 'commute' ? (
          <TimeStepper
            label={words.last}
            value={settings.lastRideHome ?? allRules.planning.lastRideHome}
            onChange={(lastRideHome) => changeSettings({ lastRideHome })}
          />
        ) : ride.type === 'motor' ? (
          <Stepper
            label={words.engine}
            value={`${ride.cc} cc`}
            onLess={() => stepEngine(-1)}
            onMore={() => stepEngine(1)}
          />
        ) : (
          <Stepper
            label={words.plate}
            value={ride.plateEnd === null ? words.noPlate : String(ride.plateEnd)}
            onLess={() => stepPlate(-1)}
            onMore={() => stepPlate(1)}
          />
        )}
      </Fields>
      {shown.map(([title, note], index) => (
        <Card key={title} tint={index === 0 ? color.yellow : color.white}>
          <Sign size={17}>{title}</Sign>
          <Body size={16}>{note}</Body>
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  plate: {
    minHeight: 128,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 14,
    backgroundColor: color.white,
    borderWidth: 6,
    borderColor: color.ink,
    borderRadius: 16,
  },
});
