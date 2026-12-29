import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { formatMinute, type Plan, type Recovery } from '@/engine';
import type { Text } from '@/i18n';
import { goBack, type OpenTrip, useText, useTrip } from '@/state/hooks';
import { useApp } from '@/state/store';
import { usedPlaces } from '@/trip/places';
import { makePlanB } from '@/trip/planB';
import { Body, Button, Card, Missing, NoPlan, Row, Screen, Sign } from '@/ui/components';
import { color } from '@/ui/theme';

const FORK = 'M177 0V34C177 60 88 44 88 96M177 34C177 60 266 44 266 96';

export default function PlanBRoute() {
  const open = useTrip();
  if (!open) return <Missing />;
  if (!open.result?.ok) {
    return <NoPlan tripId={open.trip.id} isComplete={open.result !== null} />;
  }
  return <PlanBScreen open={open} plan={open.result.plan} />;
}

function describe(recovery: Recovery, text: Text): string {
  const home = formatMinute(recovery.plan.homeAt, true);
  if (recovery.type === 'branch') return text.planB.branch(recovery.branch.name, home);
  return text.planB[recovery.type](home);
}

function PlanBScreen({ open, plan }: { open: OpenTrip; plan: Plan }) {
  const text = useText();
  const words = text.planB;
  const { trip, context } = open;
  const trips = useApp((state) => state.trips);
  const planB = useMemo(
    () => makePlanB(trip, plan, context, usedPlaces(trips)),
    [trip, plan, context, trips],
  );
  if (!planB) return <Missing />;

  const { stop, recovery } = planB;
  const blocked = trip.stops
    .filter((other) => other.needs.some((item) => stop.gives.includes(item)))
    .map((other) => other.name);
  const from = plan.visits.findIndex((visit) => visit.stopId === stop.id);

  return (
    <Screen
      title={words.title}
      tint={color.green}
      footer={
        <Row>
          <Button
            label={words.ok}
            onPress={goBack}
            tint={color.red}
            labelTint={color.white}
            size={19}
          />
        </Row>
      }
    >
      <Card>
        <Body size={16}>{words.risk}</Body>
        <Sign size={30} tint={color.red} numberOfLines={2} adjustsFontSizeToFit>
          {`${stop.name}, ${formatMinute(planB.arriveAt)}`}
        </Sign>
        <Body size={16}>{blocked.length > 0 ? words.blocks(blocked.join(', ')) : words.alone}</Body>
      </Card>
      {recovery ? (
        <>
          <Svg width="100%" height={84} viewBox="0 0 354 96" style={styles.fork}>
            <Path d={FORK} fill="none" stroke={color.ink} strokeWidth={34} />
            <Path
              d={FORK}
              fill="none"
              stroke={color.yellow}
              strokeWidth={4}
              strokeDasharray="12 9"
            />
          </Svg>
          <Row>
            <Legs
              open={open}
              note={words.open}
              title={words.planA}
              plan={{ ...plan, visits: plan.visits.slice(from) }}
            />
            <Legs open={open} note={words.closed} title={words.title} plan={recovery.plan} isB />
          </Row>
          <Card tint={color.ink}>
            <Sign size={18} tint={color.yellow}>
              {words.decide(formatMinute(planB.decideBy, true))}
            </Sign>
            <Body tint={color.white}>{describe(recovery, text)}</Body>
          </Card>
        </>
      ) : (
        <Card tint={color.ink}>
          <Body tint={color.white}>{words.none}</Body>
        </Card>
      )}
    </Screen>
  );
}

interface LegsProps {
  open: OpenTrip;
  note: string;
  title: string;
  plan: Plan;
  isB?: boolean;
}

function Legs({ open, note, title, plan, isB = false }: LegsProps) {
  const text = useText();
  const leg = (key: string, time: number, name: string) => (
    <View key={key} style={styles.leg}>
      <Body size={14}>{formatMinute(time)}</Body>
      <Sign size={15}>{name}</Sign>
    </View>
  );
  return (
    <Card tint={isB ? color.yellow : color.white} style={styles.legs}>
      <Body size={14}>{note}</Body>
      <Sign size={20}>{title}</Sign>
      {plan.visits.map((visit) => leg(visit.stopId, visit.arriveAt, open.stop(visit.stopId).name))}
      {leg('home', plan.homeAt, text.planB.home)}
    </Card>
  );
}

const styles = StyleSheet.create({
  fork: { marginTop: -10, marginBottom: -10 },
  legs: { flex: 1 },
  leg: {
    paddingTop: 6,
    marginTop: 6,
    borderTopWidth: 2,
    borderStyle: 'dashed',
    borderColor: color.ink,
  },
});
