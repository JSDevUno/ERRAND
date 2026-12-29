import { router } from 'expo-router';
import { Linking, StyleSheet, View } from 'react-native';

import { ESTIMATES, estimateLeg, formatMinute, type Leg, NEARBY_LEG } from '@/engine';
import { directionsUrl } from '@/services/googleMaps';
import { useText, useTrip } from '@/state/hooks';
import { useApp } from '@/state/store';
import { Body, Button, Card, Missing, Notice, Row, Screen, Sign } from '@/ui/components';
import { peso } from '@/ui/format';
import { color } from '@/ui/theme';

export default function Rides() {
  const text = useText();
  const words = text.rides;
  const open = useTrip();
  const lastRideHome = useApp((state) => state.settings.lastRideHome);
  const plan = open?.result?.ok ? open.result.plan : null;
  const visit = plan?.visits[0];
  if (!open || !visit || !open.trip.start) return <Missing />;

  const { trip } = open;
  const stop = open.stop(visit.stopId);
  const from = trip.progress?.at ?? open.trip.start;
  const leg: Leg =
    stop.place && !stop.isNearby ? estimateLeg(from.at, stop.place.at, trip.ride) : NEARBY_LEG;
  const isWalk = leg.moving === 0;
  const minutes = visit.arriveAt - visit.leaveAt;
  const target = stop.place?.at ?? `${stop.name} ${from.name}`;

  return (
    <Screen
      title={words.title(stop.name)}
      tint={color.sky}
      footer={
        <>
          <Row>
            <Button
              label={words.none}
              tint={color.pink}
              size={15}
              onPress={() => router.push(`/ride/${trip.id}`)}
            />
          </Row>
          <Row>
            <Button
              label={text.map.google}
              tint={color.red}
              labelTint={color.white}
              onPress={() => void Linking.openURL(directionsUrl(target, trip.ride))}
            />
          </Row>
        </>
      }
    >
      <Body>{words.arrive}</Body>
      <Sign size={52}>{formatMinute(visit.arriveAt)}</Sign>
      <Body>{words.total(text.minutes(minutes), peso(visit.travelCost))}</Body>
      <View style={styles.legs}>
        {isWalk ? (
          <Card>
            <Sign size={19}>{words.walk}</Sign>
            <Body size={16}>{words.walkNote}</Body>
          </Card>
        ) : (
          <>
            <Card>
              <Body size={16}>{words.wait}</Body>
              <Sign size={19}>{text.minutes(ESTIMATES.commute.waitMinutes)}</Sign>
            </Card>
            <Card tint={color.yellow}>
              <Body size={16}>{words.ride}</Body>
              <Sign size={19}>{text.minutes(minutes - ESTIMATES.commute.waitMinutes)}</Sign>
            </Card>
          </>
        )}
      </View>
      <Notice>{words.exact}</Notice>
      <Card tint={color.ink}>
        <Sign size={17} tint={color.yellow}>
          {words.last(formatMinute(lastRideHome, true))}
        </Sign>
        <Body size={16} tint={color.white}>
          {words.lastNote}
        </Body>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  legs: { gap: 10, paddingLeft: 18, borderLeftWidth: 8, borderColor: color.ink },
});
