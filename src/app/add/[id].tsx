import { router } from 'expo-router';

import { OTHER } from '@/rules/schema';
import { useText, useTrip } from '@/state/hooks';
import { tripDefaults, useApp } from '@/state/store';
import { createStop } from '@/trip/trip';
import { Card, Missing, Screen, Sign } from '@/ui/components';
import { color } from '@/ui/theme';

export default function Add() {
  const text = useText();
  const open = useTrip();
  const language = useApp((state) => state.settings.language);
  const kinds = useApp((state) => state.rules.kinds);
  const saveTrip = useApp((state) => state.saveTrip);
  if (!open) return <Missing />;
  const { trip } = open;

  const add = (kind: string) => {
    const stop = createStop(kind, { ...tripDefaults(), start: trip.start });
    const isFirst = trip.stops.length === 0;
    saveTrip({ ...trip, name: isFirst ? stop.name : trip.name, stops: [...trip.stops, stop] });
    router.replace(`/stop/${trip.id}?stop=${stop.id}`);
  };
  // The user's own kinds come first, because they chose to keep them.
  const own = kinds.filter((kind) => kind.id.startsWith('my-'));
  const listed = kinds.filter((kind) => !own.includes(kind));

  return (
    <Screen title={text.add.title} tint={color.pink}>
      {[...own, ...listed].map(({ id, name }) => (
        <Card
          key={id}
          tint={
            id === OTHER ? color.yellow : own.some((k) => k.id === id) ? color.green : color.white
          }
          onPress={() => add(id)}
        >
          <Sign size={19}>{id === OTHER ? text.add.custom : name[language]}</Sign>
        </Card>
      ))}
    </Screen>
  );
}
