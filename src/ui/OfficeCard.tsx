import { Linking, StyleSheet, View } from 'react-native';

import { addDays } from '@/engine';
import { kindOf, serviceOf } from '@/rules/rules';
import { OTHER_SERVICE } from '@/rules/schema';
import { useItemName, useText } from '@/state/hooks';
import { tripDefaults, useApp } from '@/state/store';
import type { Trip, TripStop } from '@/trip/model';
import { chooseService } from '@/trip/trip';
import { Body, Button, Card, Notice, Row, Sign, TimeStepper } from './components';
import { shortDay } from './format';
import { color } from './theme';

const MORNING = 9 * 60;

/** Asks why the user goes to an office, then shows what that office asks for. */
export function OfficeCard({ trip, stop }: { trip: Trip; stop: TripStop }) {
  const text = useText();
  const words = text.office;
  const itemName = useItemName();
  const rules = useApp((state) => state.rules);
  const today = useApp((state) => state.today);
  const language = useApp((state) => state.settings.language);
  const saveTrip = useApp((state) => state.saveTrip);
  const setHeld = useApp((state) => state.setHeld);
  const kind = kindOf(rules, stop.kind);
  if (kind.services.length === 0) return null;

  const service = serviceOf(kind, stop.service);
  const change = (part: Partial<TripStop>) =>
    saveTrip({ ...trip, stops: trip.stops.map((s) => (s.id === stop.id ? { ...s, ...part } : s)) });
  const choose = (id: string) =>
    saveTrip(chooseService(trip, stop.id, id, { ...tripDefaults(), start: trip.start }));
  const choices = [
    ...kind.services.map(({ id, name }) => ({ id, name: name[language] })),
    { id: OTHER_SERVICE, name: words.other },
  ];
  const checkedOn = service?.checkedOn ?? null;
  const isOld = checkedOn !== null && addDays(checkedOn, rules.planning.recheckAfterDays) < today;

  return (
    <Card style={styles.card}>
      <Sign size={20}>{stop.name}</Sign>
      {stop.isAdded && stop.gives.length > 0 ? (
        <>
          <Body size={15}>{words.addedFor(stop.gives.map(itemName).join(', '))}</Body>
          <Row>
            <Button
              label={words.haveIt(stop.gives.map(itemName).join(', '))}
              size={15}
              tint={color.green}
              onPress={() => stop.gives.forEach((item) => setHeld(item, true))}
            />
          </Row>
        </>
      ) : null}
      {stop.isAdded ? null : (
        <>
          <Body>{words.why}</Body>
          <Row>
            {choices.map(({ id, name }) => {
              const isChosen = (service?.id ?? stop.service) === id;
              return (
                <Button
                  key={id}
                  label={name}
                  size={15}
                  tint={isChosen ? color.ink : color.white}
                  labelTint={isChosen ? color.white : color.ink}
                  onPress={() => choose(id)}
                />
              );
            })}
          </Row>
        </>
      )}

      {service?.booking ? (
        <Booking
          url={service.booking}
          stop={stop}
          onChange={(appointment, isUnbooked) => change({ appointment, isUnbooked })}
        />
      ) : null}

      {service ? (
        <View style={styles.list}>
          <Body>{words.bring}</Body>
          {service.checklist.map((line) => (
            <Body key={line.text.en} size={16}>{`• ${line.text[language]}`}</Body>
          ))}
          {service.note ? <Body size={15}>{service.note[language]}</Body> : null}
        </View>
      ) : null}
      {service || stop.service === OTHER_SERVICE ? (
        <Notice>
          {checkedOn === null
            ? words.unchecked
            : isOld
              ? words.old(shortDay(checkedOn, text))
              : words.checked(shortDay(checkedOn, text))}
        </Notice>
      ) : null}
      {service?.source ? (
        <Row>
          <Button
            label={words.site}
            size={15}
            onPress={() => void Linking.openURL(service.source ?? '')}
          />
        </Row>
      ) : null}
    </Card>
  );
}

interface BookingProps {
  url: string;
  stop: TripStop;
  onChange: (appointment: number | null, isUnbooked: boolean) => void;
}

function Booking({ url, stop, onChange }: BookingProps) {
  const words = useText().office;
  const isBooked = stop.appointment !== null;
  return (
    <>
      <Body>{words.booked}</Body>
      <Row>
        <Button
          label={words.yes}
          size={15}
          tint={isBooked ? color.ink : color.white}
          labelTint={isBooked ? color.white : color.ink}
          onPress={() => onChange(stop.appointment ?? MORNING, false)}
        />
        <Button
          label={words.no}
          size={15}
          tint={stop.isUnbooked ? color.ink : color.white}
          labelTint={stop.isUnbooked ? color.white : color.ink}
          onPress={() => onChange(null, true)}
        />
      </Row>
      {stop.appointment === null ? null : (
        <Row>
          <TimeStepper
            label={words.time}
            value={stop.appointment}
            onChange={(appointment) => onChange(appointment, false)}
          />
        </Row>
      )}
      {stop.isUnbooked ? (
        <>
          <Notice>{words.bookFirst}</Notice>
          <Row>
            <Button
              label={words.book}
              size={15}
              tint={color.yellow}
              onPress={() => void Linking.openURL(url)}
            />
          </Row>
        </>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({ card: { gap: 8 }, list: { gap: 4 } });
