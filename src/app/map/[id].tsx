import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatMinute } from '@/engine';
import { MapCanvas } from '@/map/MapCanvas';
import type { MapPoint } from '@/map/mapStyle';
import { directionsUrl } from '@/services/googleMaps';
import { useOnline, useText, useTrip } from '@/state/hooks';
import { useApp } from '@/state/store';
import type { Place } from '@/trip/model';
import { Body, Button, Missing, NoPlan, Notice, Row, Sign } from '@/ui/components';
import { MapHeader } from '@/ui/MapHeader';
import { color } from '@/ui/theme';

export default function MapScreen() {
  const text = useText();
  const open = useTrip();
  const isOnline = useOnline();
  const insets = useSafeAreaInsets();
  const is3D = useApp((state) => state.settings.is3D);
  const changeSettings = useApp((state) => state.changeSettings);
  const [hasFailed, setFailed] = useState(false);

  const points = useMemo<MapPoint[]>(() => {
    if (!open?.result?.ok || !open.trip.start) return [];
    const { trip, result, stop } = open;
    const from = (trip.progress?.at ?? trip.start) as Place;
    const later = result.plan.visits.flatMap((visit, index): MapPoint[] => {
      const { place, isNearby, name } = stop(visit.stopId);
      const kind = index === 0 ? 'next' : 'later';
      return place && !isNearby
        ? [{ id: visit.stopId, label: `${index + 1} ${name}`, at: place.at, kind }]
        : [];
    });
    return [{ id: 'user', label: text.map.you, at: from.at, kind: 'user' }, ...later];
  }, [open, text]);

  if (!open) return <Missing />;
  if (!open.result?.ok) {
    return <NoPlan tripId={open.trip.id} isComplete={open.result !== null} />;
  }
  const { trip, result } = open;
  const next = result.plan.visits[0];
  const nextStop = next && open.stop(next.stopId);
  const target = nextStop
    ? (nextStop.place?.at ?? `${nextStop.name} ${trip.start?.name ?? ''}`)
    : (trip.start as Place).at;

  return (
    <View style={styles.screen}>
      <View style={styles.map}>
        <MapCanvas points={points} is3D={is3D} onFail={() => setFailed(true)} />
      </View>
      <MapHeader
        title={trip.name}
        is3D={is3D}
        onChange={(value) => changeSettings({ is3D: value })}
      />
      {hasFailed || !isOnline ? (
        <View style={styles.notice}>
          <Notice>{text.map.offline}</Notice>
        </View>
      ) : null}
      <View style={[styles.panel, { paddingBottom: Math.max(insets.bottom, 12) + 8 }]}>
        <View style={styles.next}>
          <View style={styles.name}>
            <Body size={16}>{text.map.next}</Body>
            <Sign size={28} numberOfLines={1} adjustsFontSizeToFit>
              {nextStop?.name ?? text.map.home}
            </Sign>
          </View>
          <Sign size={28}>{formatMinute(next?.arriveAt ?? result.plan.homeAt)}</Sign>
        </View>
        <Body size={14}>{text.map.line}</Body>
        <Row>
          {trip.ride.type === 'commute' && next ? (
            <Button label={text.map.rides} onPress={() => router.push(`/rides/${trip.id}`)} />
          ) : null}
          <Button
            label={text.map.google}
            tint={color.red}
            labelTint={color.white}
            grow={1.2}
            onPress={() =>
              void Linking.openURL(directionsUrl(target, trip.ride, open.context.rules))
            }
          />
        </Row>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.sky },
  map: { flex: 1, overflow: 'hidden' },
  notice: { position: 'absolute', top: 120, left: 18, right: 18 },
  panel: {
    gap: 8,
    padding: 18,
    backgroundColor: color.yellow,
    borderTopWidth: 5,
    borderColor: color.ink,
  },
  next: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  name: { flex: 1 },
});
