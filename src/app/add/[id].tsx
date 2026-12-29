import { router } from 'expo-router';

import { type KindId, KIND_IDS, KINDS } from '@/language/kinds';
import { useText, useTrip } from '@/state/hooks';
import { tripDefaults, useApp } from '@/state/store';
import { createStop } from '@/trip/trip';
import { Card, Missing, Screen, Sign } from '@/ui/components';
import { color } from '@/ui/theme';

export default function Add() {
  const text = useText();
  const open = useTrip();
  const language = useApp((state) => state.settings.language);
  const saveTrip = useApp((state) => state.saveTrip);
  if (!open) return <Missing />;
  const { trip } = open;

  const add = (kind: KindId) => {
    const stop = createStop(kind, { ...tripDefaults(), start: trip.start });
    const isFirst = trip.stops.length === 0;
    saveTrip({ ...trip, name: isFirst ? stop.name : trip.name, stops: [...trip.stops, stop] });
    router.replace(`/stop/${trip.id}?stop=${stop.id}`);
  };

  return (
    <Screen title={text.add.title} tint={color.pink}>
      {KIND_IDS.map((kind) => (
        <Card
          key={kind}
          tint={kind === 'other' ? color.yellow : color.white}
          onPress={() => add(kind)}
        >
          <Sign size={19}>{kind === 'other' ? text.add.custom : KINDS[kind].name[language]}</Sign>
        </Card>
      ))}
    </Screen>
  );
}
