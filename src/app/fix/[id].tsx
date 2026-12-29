import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';

import { type Fix, formatMinute, type Issue, suggestFixes } from '@/engine';
import { type ItemId, KINDS, PROVIDERS } from '@/language/kinds';
import { goBack, type OpenTrip, useItemName, useText, useTrip } from '@/state/hooks';
import { tripDefaults, useApp } from '@/state/store';
import type { Trip } from '@/trip/model';
import { createStop, toProblem } from '@/trip/trip';
import { Body, Button, Card, Missing, Notice, Row, Screen, Sign } from '@/ui/components';
import { peso } from '@/ui/format';
import { color } from '@/ui/theme';

export default function FixRoute() {
  const open = useTrip();
  if (!open?.result) return <Missing />;
  return <FixScreen open={open} />;
}

function applyFix(trip: Trip, fix: Fix): Trip {
  switch (fix.type) {
    case 'drop':
      return { ...trip, stops: trip.stops.filter((stop) => stop.id !== fix.stopId) };
    case 'later':
      return { ...trip, returnBy: fix.returnBy };
    case 'budget':
      return { ...trip, budget: Math.ceil(fix.budget + (trip.progress?.spent ?? 0)) };
    case 'shorten':
      return {
        ...trip,
        stops: trip.stops.map((s) => (s.id === fix.stopId ? { ...s, duration: fix.duration } : s)),
      };
  }
}

function FixScreen({ open }: { open: OpenTrip }) {
  const text = useText();
  const words = text.fix;
  const saveTrip = useApp((state) => state.saveTrip);
  const { stop: focus } = useLocalSearchParams<{ stop?: string }>();
  const { trip, context, result } = open;
  const [picked, setPicked] = useState(0);
  const issues = result && !result.ok ? result.issues : [];
  const isSolved = result?.ok === true && !focus;
  const fixes = useMemo(
    () =>
      issues.length > 0 || isSolved
        ? []
        : suggestFixes(toProblem(trip, context), focus, context.lookup).slice(0, 6),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [trip, context, focus],
  );
  const chosen = fixes[picked];

  const titleOf = (fix: Fix): string => {
    if (fix.type === 'later') return words.later(formatMinute(fix.returnBy, true));
    if (fix.type === 'budget') return words.budget(peso(fix.budget));
    return words[fix.type](open.stop(fix.stopId).name);
  };
  const noteOf = (fix: Fix): string => {
    if (fix.type === 'later') return words.laterNote;
    if (fix.type === 'budget') return words.budgetNote;
    const home = words.dropNote(formatMinute(fix.plan.homeAt, true));
    return fix.type === 'drop' ? home : `${words.shortenNote(text.minutes(fix.duration))} ${home}`;
  };
  const apply = () => {
    if (!chosen) return;
    const changed = applyFix(trip, chosen);
    // A skipped stop that was just made to fit must not be skipped again.
    const isKept = focus && chosen.type !== 'drop';
    saveTrip(
      isKept
        ? {
            ...changed,
            stops: changed.stops.map((s) => (s.id === focus ? { ...s, must: true } : s)),
          }
        : changed,
    );
    goBack();
  };

  return (
    <Screen
      title={words.title}
      tint={color.red}
      isDark
      footer={
        <Row>
          <Button label={words.edit} onPress={() => router.push(`/build/${trip.id}`)} size={15} />
          {isSolved ? (
            <Button label={text.why.back} onPress={goBack} tint={color.yellow} grow={1.4} />
          ) : null}
          {chosen ? (
            <Button
              label={words.apply}
              onPress={apply}
              tint={color.ink}
              labelTint={color.white}
              grow={1.4}
            />
          ) : null}
        </Row>
      }
    >
      {issues.map((issue, index) => (
        <IssueCard key={index} issue={issue} open={open} />
      ))}
      {fixes.length > 0 ? <Body tint={color.white}>{words.ways}</Body> : null}
      {fixes.map((fix, index) => (
        <Card
          key={index}
          tint={index === picked ? color.yellow : color.white}
          isSelected={index === picked}
          onPress={() => setPicked(index)}
        >
          <Sign size={19}>{titleOf(fix)}</Sign>
          <Body size={16}>{noteOf(fix)}</Body>
        </Card>
      ))}
      {isSolved ? <Notice>{words.fits}</Notice> : null}
      {!isSolved && issues.length === 0 && fixes.length === 0 ? (
        <Notice>{words.none}</Notice>
      ) : null}
    </Screen>
  );
}

function IssueCard({ issue, open: { trip, stop: stopOf } }: { issue: Issue; open: OpenTrip }) {
  const text = useText();
  const words = text.fix;
  const itemName = useItemName();
  const language = useApp((state) => state.settings.language);
  const saveTrip = useApp((state) => state.saveTrip);
  const setHeld = useApp((state) => state.setHeld);

  if (issue.type === 'too-many-stops') return <Notice>{words.tooMany(issue.max)}</Notice>;
  const stop = stopOf(issue.stopId);

  if (issue.type === 'missing-item') {
    const provider = PROVIDERS[issue.item as ItemId];
    return (
      <Card style={{ gap: 10 }}>
        <Sign size={19}>{words.missing(itemName(issue.item), stop.name)}</Sign>
        <Row>
          <Button
            label={words.haveIt}
            onPress={() => setHeld(issue.item, true)}
            tint={color.green}
            size={15}
          />
          {provider ? (
            <Button
              label={words.getIt(KINDS[provider].name[language])}
              size={15}
              onPress={() => {
                const extra = createStop(
                  provider,
                  { ...tripDefaults(), start: trip.start },
                  { isAdded: true },
                );
                saveTrip({ ...trip, stops: [...trip.stops, extra] });
              }}
            />
          ) : null}
        </Row>
      </Card>
    );
  }
  const isClosed = issue.type === 'closed';
  return (
    <Card style={{ gap: 10 }}>
      <Sign size={19}>{isClosed ? words.closed(stop.name) : words.past(stop.name)}</Sign>
      {isClosed && issue.holiday ? <Body>{words.holiday(issue.holiday)}</Body> : null}
      <Row>
        <Button
          label={words.otherDay}
          size={15}
          tint={color.yellow}
          onPress={() => router.push(`/days/${trip.id}`)}
        />
        <Button
          label={isClosed ? words.edit : words.changeTime}
          size={15}
          onPress={() => router.push(`/stop/${trip.id}?stop=${stop.id}`)}
        />
      </Row>
    </Card>
  );
}
