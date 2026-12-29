import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';

import { kindOf } from '@/rules/rules';
import { fromLinkData } from '@/services/share';
import { useText } from '@/state/hooks';
import { newId, tripDefaults, useApp } from '@/state/store';
import type { Trip } from '@/trip/model';
import { createStop, translateTrip } from '@/trip/trip';
import { Body, Button, Card, Notice, Row, Screen, Sign } from '@/ui/components';
import { color } from '@/ui/theme';

/** Opens a shared link. Nothing is saved until the user agrees. */
export default function Import() {
  const text = useText();
  const words = text.import;
  const { d } = useLocalSearchParams<{ d?: string }>();
  const saveTrip = useApp((state) => state.saveTrip);
  const addItem = useApp((state) => state.addItem);
  const shared = useMemo(() => (d ? fromLinkData(d) : null), [d]);

  const add = () => {
    if (!shared) return;
    // Bring along items only the sender had, so their names are readable here.
    for (const [id, name] of Object.entries(shared.items)) addItem(name, false, id);
    const defaults = tripDefaults();
    const start = defaults.start ?? shared.start;
    const trip: Trip = {
      id: newId(),
      name: shared.name,
      date: defaults.today,
      status: 'planned',
      start,
      departAt: shared.departAt,
      returnBy: Math.max(shared.returnBy, shared.departAt + 15),
      budget: null,
      // Their engine size or plate would be wrong for this user.
      ride: defaults.ride,
      stops: shared.stops.map((stop) => ({
        ...stop,
        id: newId(),
        // A kind the sender made does not exist here.
        kind: kindOf(defaults.rules, stop.kind).id,
        notBefore: null,
        checkedOn: null,
        isUnbooked: false,
        place: stop.place ?? createStop(stop.kind, { ...defaults, start }).place,
      })),
      progress: null,
      reminderId: null,
      createdAt: new Date().toISOString(),
    };
    saveTrip(translateTrip(trip, defaults.rules, defaults.language));
    router.replace(`/build/${trip.id}`);
  };

  return (
    <Screen
      title={words.title}
      tint={color.pink}
      footer={
        <Row>
          <Button
            label={shared ? words.add : text.common.goHome}
            onPress={shared ? add : () => router.replace('/')}
            tint={color.ink}
            labelTint={color.white}
          />
        </Row>
      }
    >
      {shared ? (
        <>
          <Sign size={32} tint={color.red}>
            {shared.name}
          </Sign>
          <Body>{words.note}</Body>
          {shared.stops.map((stop, index) => (
            <Card key={index}>
              <Sign size={18}>{stop.name}</Sign>
              <Body size={15}>{stop.isNearby ? text.common.nearby : (stop.place?.name ?? '')}</Body>
            </Card>
          ))}
        </>
      ) : (
        <Notice>{words.bad}</Notice>
      )}
    </Screen>
  );
}
