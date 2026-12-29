import { router } from 'expo-router';
import { StyleSheet } from 'react-native';

import { formatMinute } from '@/engine';
import { atThisMoment, goBack, useText, useTrip } from '@/state/hooks';
import { newId, nowMinute, useApp } from '@/state/store';
import { moveToNewTrip, settle } from '@/trip/trip';
import { Body, Button, Card, Missing, NoPlan, Row, Screen, Sign } from '@/ui/components';
import { color } from '@/ui/theme';

export default function ProblemScreen() {
  const text = useText();
  const words = text.problem;
  const open = useTrip();
  const saveTrip = useApp((state) => state.saveTrip);
  if (!open) return <Missing />;
  if (!open.result?.ok) {
    return <NoPlan tripId={open.trip.id} isComplete={open.result !== null} />;
  }

  const { trip, context, result } = open;
  const visit = result.plan.visits[0];
  const stop = visit && open.stop(visit.stopId);

  const moveLater = () => {
    if (!stop) return;
    const { today, later } = moveToNewTrip(trip, stop.id, context, newId);
    saveTrip(settle(today, atThisMoment(context)));
    saveTrip(later);
    router.replace(`/days/${later.id}`);
  };
  const choice = (title: string, note: string, tint: string, tilt: string, onPress: () => void) => (
    <Card
      tint={tint}
      onPress={onPress}
      label={title}
      style={[styles.choice, { transform: [{ rotate: tilt }] }]}
    >
      <Sign size={26}>{title}</Sign>
      <Body>{note}</Body>
    </Card>
  );

  return (
    <Screen
      title={words.title}
      tint={color.red}
      isDark
      footer={
        <Row>
          <Button label={words.nothing} onPress={goBack} tint={color.ink} labelTint={color.white} />
        </Row>
      }
    >
      <Body tint={color.white}>
        {words.intro(stop?.name ?? text.go.home, formatMinute(nowMinute(), true))}
      </Body>
      {stop ? (
        <>
          {choice(words.closed, words.closedNote, color.white, '-1deg', () =>
            router.replace(`/replan/${trip.id}?stop=${stop.id}`),
          )}
          {choice(words.full, words.fullNote, color.yellow, '0.8deg', moveLater)}
        </>
      ) : null}
      {choice(words.missing, words.missingNote, color.green, '-0.6deg', () =>
        router.push('/items'),
      )}
      {choice(words.noRide, words.noRideNote, color.pink, '1deg', () =>
        router.push(`/ride/${trip.id}`),
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  choice: { minHeight: 104, justifyContent: 'center', marginVertical: 5, borderWidth: 4 },
});
