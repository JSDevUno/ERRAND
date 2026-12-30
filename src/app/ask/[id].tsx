import { router } from 'expo-router';

import { kindOf } from '@/rules/rules';
import { useText, useTrip } from '@/state/hooks';
import { useApp } from '@/state/store';
import { isPointless } from '@/trip/trip';
import { Body, Button, Missing, Row, Screen } from '@/ui/components';
import { OfficeCard } from '@/ui/OfficeCard';
import { color } from '@/ui/theme';

/** Questions about offices, asked once before the route is worked out. */
export default function Ask() {
  const text = useText();
  const open = useTrip();
  const rules = useApp((state) => state.rules);
  if (!open) return <Missing />;
  const { trip, context } = open;
  const offices = trip.stops.filter(
    (stop) => kindOf(rules, stop.kind).services.length > 0 && !isPointless(stop, context.held),
  );

  return (
    <Screen
      title={text.office.title}
      tint={color.green}
      footer={
        <Row>
          <Button
            label={text.build.solve}
            onPress={() => router.replace(`/ticket/${trip.id}`)}
            tint={color.red}
            labelTint={color.white}
            size={20}
          />
        </Row>
      }
    >
      <Body>{text.office.intro}</Body>
      {offices.map((stop) => (
        <OfficeCard key={stop.id} trip={trip} stop={stop} />
      ))}
    </Screen>
  );
}
