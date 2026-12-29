import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';

import { formatMinute, type Plan } from '@/engine';
import { ai } from '@/services/ai';
import { goBack, type OpenTrip, useItemName, useText, useTrip } from '@/state/hooks';
import { useApp } from '@/state/store';
import { explainPlan } from '@/trip/explain';
import { Body, Button, Missing, NoPlan, Row, Screen, Sign } from '@/ui/components';
import { color } from '@/ui/theme';

const NAME_WIDTH = 86;
const ROW = 58;
const HOLE = 40;

export default function WhyRoute() {
  const open = useTrip();
  if (!open) return <Missing />;
  if (!open.result?.ok) {
    return <NoPlan tripId={open.trip.id} isComplete={open.result !== null} />;
  }
  return <Why open={open} plan={open.result.plan} />;
}

function Why({ open, plan }: { open: OpenTrip; plan: Plan }) {
  const text = useText();
  const itemName = useItemName();
  const language = useApp((state) => state.settings.language);
  const isAiOn = useApp((state) => state.settings.isAiOn);
  const facts = explainPlan(open.trip, plan, open.context.held, text, itemName);
  const [fromAi, setFromAi] = useState<{ facts: string; answer: string } | null>(null);

  useEffect(() => {
    if (!isAiOn) return;
    let isCurrent = true;
    void ai.explain(facts, language).then((answer) => {
      if (isCurrent && answer) setFromAi({ facts, answer });
    });
    return () => {
      isCurrent = false;
    };
  }, [facts, language, isAiOn]);
  const answer = fromAi?.facts === facts ? fromAi.answer : null;

  return (
    <Screen
      title={text.why.title}
      tint={color.ink}
      isDark
      footer={
        <Row>
          <Button label={text.why.back} onPress={goBack} tint={color.yellow} />
        </Row>
      }
    >
      <Body tint={color.white}>{text.why.intro}</Body>
      <Holes open={open} plan={plan} />
      <Sign size={26} tint={color.yellow}>
        {text.why.tried(plan.expanded)}
      </Sign>
      {answer ? (
        <Body size={14} tint={color.yellow}>
          {text.why.byAi}
        </Body>
      ) : null}
      <Body tint={color.white}>{answer ?? facts}</Body>
    </Screen>
  );
}

/** Stops down the side, order across the top. Each filled hole was tried by A*. */
function Holes({ open, plan }: { open: OpenTrip; plan: Plan }) {
  const text = useText();
  const [width, setWidth] = useState(0);
  const count = plan.visits.length;
  const rows = [...plan.visits].reverse().map((visit) => visit.stopId);
  const column = count > 0 ? (width - NAME_WIDTH) / count : 0;
  const hole = Math.max(0, Math.min(HOLE, column - 4));
  const line = plan.visits
    .map((visit, position) => {
      const x = NAME_WIDTH + column * (position + 0.5);
      return `${x},${ROW * (rows.indexOf(visit.stopId) + 0.5)}`;
    })
    .join(' ');

  const cell = (stopId: string, position: number) => {
    const tries = plan.attempts.filter((a) => a.stopId === stopId && a.position === position);
    const isWinner = tries.some((attempt) => attempt.won);
    const best = Math.min(...tries.map((attempt) => attempt.estimate));
    return { isTried: tries.length > 0, isWinner, best };
  };

  return (
    <View style={styles.ticket}>
      <View style={styles.head}>
        <Sign size={16}>{text.why.ticket}</Sign>
        <Body size={15}>{text.why.home}</Body>
      </View>
      <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        {width > 0 ? (
          <Svg width={width} height={ROW * count} style={StyleSheet.absoluteFill}>
            <Polyline points={line} fill="none" stroke={color.red} strokeWidth={6} />
          </Svg>
        ) : null}
        {rows.map((stopId) => (
          <View key={stopId} style={styles.row}>
            <Body size={14} numberOfLines={2} style={styles.name}>
              {open.stop(stopId).name}
            </Body>
            {Array.from({ length: count }, (_, position) => {
              const { isTried, isWinner, best } = cell(stopId, position);
              const fill = isWinner ? color.red : isTried ? color.ink : color.pink;
              return (
                <View key={position} style={styles.cell}>
                  <View
                    style={[
                      styles.hole,
                      { width: hole, height: hole, borderRadius: hole / 2, backgroundColor: fill },
                      isWinner && { borderColor: color.red },
                    ]}
                  >
                    {isTried && hole > 22 ? (
                      <Body
                        size={Math.min(12, hole * 0.34)}
                        tint={color.white}
                        numberOfLines={1}
                        maxFontSizeMultiplier={1}
                      >
                        {formatMinute(best)}
                      </Body>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  ticket: { padding: 12, backgroundColor: color.pink },
  head: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: 6,
    borderBottomWidth: 3,
    borderColor: color.ink,
  },
  row: { height: ROW, flexDirection: 'row', alignItems: 'center' },
  name: { width: NAME_WIDTH, paddingRight: 4 },
  cell: { flex: 1, alignItems: 'center' },
  hole: { alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: color.ink },
});
