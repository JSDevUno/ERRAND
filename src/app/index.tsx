import { type Href, router } from 'expo-router';
import { type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import type { Text } from '@/i18n';
import { useAiStatus, useText } from '@/state/hooks';
import { todayDate, useApp } from '@/state/store';
import type { Trip } from '@/trip/model';
import { needsPlace } from '@/trip/trip';
import { AiCard } from '@/ui/AiCard';
import { Body, Notice, Sign } from '@/ui/components';
import { longDay, rideName } from '@/ui/format';
import { color, screen } from '@/ui/theme';

const RANK = { active: 0, planned: 1, done: 2 } as const;
const LOOKS = [
  { tint: color.white, tilt: '-1.6deg', ink: color.red },
  { tint: color.green, tilt: '1.2deg', ink: color.ink },
  { tint: color.pink, tilt: '-0.9deg', ink: color.ink },
] as const;

/** Next trips first, then finished ones with the newest on top. */
function compareTrips(a: Trip, b: Trip): number {
  if (a.status !== b.status) return RANK[a.status] - RANK[b.status];
  return a.status === 'done' ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date);
}

const isIncomplete = (trip: Trip): boolean =>
  !trip.start || trip.stops.length === 0 || trip.stops.some(needsPlace);

function hrefOf(trip: Trip): Href {
  if (trip.status === 'active') return `/go/${trip.id}`;
  if (trip.status === 'done') return `/done/${trip.id}`;
  return isIncomplete(trip) ? `/build/${trip.id}` : `/ticket/${trip.id}`;
}

function noteOf(trip: Trip, text: Text): string {
  if (trip.status === 'planned' && isIncomplete(trip)) return text.home.unfinished;
  const via = trip.stops
    .slice(0, 3)
    .map((stop) => stop.name)
    .join(', ');
  return `${longDay(trip.date, todayDate(), text)}, ${rideName(trip.ride, text)}, via ${via}`;
}

export default function Home() {
  const text = useText();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const isShort = height < screen.short;
  const side = Math.max(14, (width - screen.column) / 2);
  const trips = useApp((state) => state.trips);
  const ride = useApp((state) => state.settings.ride);
  const aiStatus = useAiStatus();
  const hasSeenAiOffer = useApp((state) => state.settings.hasSeenAiOffer);
  const changeSettings = useApp((state) => state.changeSettings);
  const isAiOffered =
    aiStatus.state === 'downloading' ||
    aiStatus.state === 'preparing' ||
    (!hasSeenAiOffer && (aiStatus.state === 'missing' || aiStatus.state === 'failed'));
  const hasSaveProblem = useApp((state) => state.hasSaveProblem);
  const sorted = trips.filter((trip) => trip.stops.length > 0).sort(compareTrips);

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={[styles.roof, { paddingHorizontal: side }, isShort && styles.lowRoof]}>
        <View style={styles.lamp} />
        <Sign
          accessibilityRole="header"
          size={isShort ? 34 : 48}
          tint={color.yellow}
          numberOfLines={1}
          style={styles.name}
        >
          E-Lakad
        </Sign>
        <View style={styles.lamp} />
      </View>

      <View style={[styles.windshield, { marginHorizontal: side }]}>
        <View style={styles.glare} />
        <View style={styles.ask}>
          <Body tint={color.white}>{text.home.ask}</Body>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={text.home.settings}
            onPress={() => router.push('/settings')}
            style={styles.settings}
          >
            <Svg
              width={26}
              height={26}
              viewBox="0 0 24 24"
              fill="none"
              stroke={color.yellow}
              strokeWidth={2.8}
            >
              <Path d="M4 7h9M19 7h1M4 17h1M11 17h9" />
              <Circle cx={16} cy={7} r={3} />
              <Circle cx={8} cy={17} r={3} />
            </Svg>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.signs}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={text.explore.button}
            onPress={() => router.push('/explore/new')}
            style={[styles.sign, styles.explore]}
          >
            <Body size={17}>{text.explore.button}</Body>
          </Pressable>
          {isAiOffered ? <AiCard onLater={() => changeSettings({ hasSeenAiOffer: true })} /> : null}
          {hasSaveProblem ? <Notice>{text.notices.save}</Notice> : null}
          {sorted.length === 0 ? (
            <View
              style={[
                styles.sign,
                { backgroundColor: color.white, transform: [{ rotate: '-1.6deg' }] },
              ]}
            >
              <Sign size={26} tint={color.red}>
                {text.home.empty}
              </Sign>
              <Body size={16}>{text.home.emptyHint}</Body>
            </View>
          ) : null}
          {sorted.map((trip, index) => {
            const look = LOOKS[index % LOOKS.length] ?? LOOKS[0];
            const isDone = trip.status === 'done';
            return (
              <Pressable
                key={trip.id}
                accessibilityRole="button"
                accessibilityLabel={text.home.trip(trip.name)}
                onPress={() => router.push(hrefOf(trip))}
                style={[
                  styles.sign,
                  {
                    backgroundColor: isDone ? color.chrome : look.tint,
                    transform: [{ rotate: look.tilt }],
                  },
                ]}
              >
                {trip.status === 'active' ? (
                  <Body size={14} tint={color.darkRed}>
                    {text.home.running}
                  </Body>
                ) : null}
                {isDone ? <Body size={14}>{text.doneScreen.past}</Body> : null}
                <Sign
                  size={30}
                  tint={isDone ? color.ink : look.ink}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {trip.name}
                </Sign>
                <Body size={15} numberOfLines={2}>
                  {noteOf(trip, text)}
                </Body>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <View style={[styles.grille, { paddingHorizontal: side }, isShort && styles.lowGrille]}>
        <Headlight label={text.home.build} onPress={() => router.push('/build/new')}>
          <Path d="M12 5v14M5 12h14" />
        </Headlight>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={text.home.say}
          onPress={() => router.push('/speak')}
          style={[styles.bars, isShort && styles.lowBars]}
        >
          {Array.from({ length: 11 }, (_, index) => (
            <View key={index} style={styles.bar} />
          ))}
          <View style={styles.badge}>
            <Svg
              width={28}
              height={28}
              viewBox="0 0 24 24"
              fill="none"
              stroke={color.yellow}
              strokeWidth={2.8}
            >
              <Rect x={9} y={3} width={6} height={11} rx={3} />
              <Path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
            </Svg>
            <Sign
              size={width < 360 ? 15 : 18}
              tint={color.white}
              numberOfLines={1}
              maxFontSizeMultiplier={1}
            >
              {text.home.say}
            </Sign>
          </View>
        </Pressable>
        <Headlight label={text.home.items} onPress={() => router.push('/items')}>
          <Path d="M4 8h16l-1.5 12h-13z" />
          <Path d="M8.5 8a3.5 3.5 0 0 1 7 0" />
        </Headlight>
      </View>

      <View
        style={[
          styles.bumper,
          { paddingHorizontal: side, paddingBottom: Math.max(insets.bottom, 10) },
        ]}
      >
        <Body size={15} align="center" style={styles.side}>
          {text.home.build}
        </Body>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${text.home.ride}: ${rideName(ride, text)}`}
          onPress={() => router.push('/ride/default')}
          style={styles.plateHolder}
        >
          <Body size={14}>{text.home.ride}</Body>
          <View style={styles.plate}>
            <Sign size={18}>{rideName(ride, text)}</Sign>
          </View>
        </Pressable>
        <Body size={15} align="center" style={styles.side}>
          {text.home.items}
        </Body>
      </View>
    </View>
  );
}

function Headlight({
  label,
  onPress,
  children,
}: {
  label: string;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={styles.light}
    >
      <View style={styles.lens}>
        <Svg
          width={32}
          height={32}
          viewBox="0 0 24 24"
          fill="none"
          stroke={color.ink}
          strokeWidth={2.8}
        >
          {children}
        </Svg>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.yellow },
  roof: {
    minHeight: 104,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: color.red,
    borderBottomWidth: 6,
    borderColor: color.ink,
  },
  lowRoof: { minHeight: 60 },
  name: {
    textShadowColor: color.ink,
    textShadowOffset: { width: 4, height: 4 },
    textShadowRadius: 0.1,
  },
  lamp: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 4,
    borderColor: color.ink,
    backgroundColor: color.amber,
  },
  windshield: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: color.indigo,
    borderWidth: 6,
    borderTopWidth: 0,
    borderColor: color.ink,
    borderBottomLeftRadius: 34,
    borderBottomRightRadius: 34,
  },
  glare: {
    position: 'absolute',
    left: '58%',
    top: -60,
    width: 90,
    height: 1600,
    backgroundColor: color.indigoLight,
    transform: [{ rotate: '24deg' }],
  },
  ask: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 18,
    paddingRight: 6,
  },
  settings: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  signs: { gap: 14, paddingHorizontal: 14, paddingTop: 6, paddingBottom: 24 },
  sign: {
    gap: 3,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 10,
    borderWidth: 3,
    borderColor: color.ink,
  },
  explore: { backgroundColor: color.yellow },
  grille: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 16,
  },
  light: {
    flexShrink: 1,
    flexBasis: 80,
    maxWidth: 80,
    aspectRatio: 1,
    borderRadius: 40,
    borderWidth: 6,
    borderColor: color.ink,
    backgroundColor: color.chrome,
    padding: 5,
  },
  lens: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 30,
    backgroundColor: color.white,
  },
  bars: {
    flexGrow: 1,
    flexBasis: 124,
    height: 128,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-evenly',
    overflow: 'hidden',
    backgroundColor: color.chrome,
    borderWidth: 6,
    borderColor: color.ink,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    borderBottomLeftRadius: 40,
    borderBottomRightRadius: 40,
  },
  lowGrille: { paddingVertical: 8 },
  lowBars: { height: 92 },
  bar: { width: 4, height: '100%', backgroundColor: color.ink },
  badge: {
    position: 'absolute',
    alignSelf: 'center',
    left: 0,
    right: 0,
    alignItems: 'center',
    gap: 4,
    paddingTop: 10,
    paddingBottom: 6,
    backgroundColor: color.red,
    borderWidth: 3,
    borderColor: color.ink,
  },
  bumper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    backgroundColor: color.chrome,
    borderTopWidth: 6,
    borderColor: color.ink,
  },
  side: { width: 76 },
  plateHolder: { alignItems: 'center', gap: 2 },
  plate: {
    minHeight: 46,
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingTop: 4,
    backgroundColor: color.white,
    borderWidth: 4,
    borderColor: color.ink,
    borderRadius: 8,
  },
});
