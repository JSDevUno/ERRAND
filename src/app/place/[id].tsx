import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { TextInput } from 'react-native';

import type { OpenHours } from '@/engine';
import { currentPlace } from '@/services/location';
import { type FoundPlace, searchPlaces } from '@/services/placeSearch';
import { atThisMoment, goBack, useText, useTrip } from '@/state/hooks';
import { tripDefaults, useApp } from '@/state/store';
import type { Place, TripStop } from '@/trip/model';
import { areasIn, branchesNear, usedPlaces } from '@/trip/places';
import { createStop, settle } from '@/trip/trip';
import {
  Body,
  Button,
  Card,
  Missing,
  Notice,
  Row,
  Screen,
  Sign,
  styles as shared,
} from '@/ui/components';
import { color } from '@/ui/theme';

type Search = { state: 'idle' | 'busy' | 'failed' } | { state: 'found'; places: FoundPlace[] };

export default function PlacePicker() {
  const text = useText();
  const open = useTrip();
  const { for: target } = useLocalSearchParams<{ for: string }>();
  const saveTrip = useApp((state) => state.saveTrip);
  const home = useApp((state) => state.settings.home);
  const rules = useApp((state) => state.rules);
  const trips = useApp((state) => state.trips);
  const changeSettings = useApp((state) => state.changeSettings);
  const [words, setWords] = useState('');
  const [search, setSearch] = useState<Search>({ state: 'idle' });
  const [isLocating, setLocating] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  if (!open) return <Missing />;

  const { trip } = open;
  const stop = trip.stops.find((other) => other.id === target);
  const areas = areasIn(rules);
  const used = usedPlaces(trips);
  const from = (trip.start ?? areas[0])?.at;
  const near = stop && from ? branchesNear(stop.kind, from, rules, used) : [];
  const ready = [...near, ...used, ...areas].filter(
    (place, index, all) => all.findIndex((other) => other.name === place.name) === index,
  );

  const choose = (
    place: Place,
    details?: {
      hours: (OpenHours | null)[] | null;
      phone: string | null;
      hoursFrom?: TripStop['hoursFrom'];
    },
  ) => {
    if (stop) {
      const change: Partial<TripStop> = {
        place: { name: place.name, at: place.at },
        isNearby: false,
        phone: details?.phone ?? null,
        checkedOn: null,
        ...(details?.hours ? { hours: details.hours, hoursFrom: details.hoursFrom ?? 'map' } : {}),
      };
      const changed = {
        ...trip,
        stops: trip.stops.map((s) => (s.id === stop.id ? { ...s, ...change } : s)),
      };
      saveTrip(trip.progress ? settle(changed, atThisMoment(open.context)) : changed);
    } else {
      const start = { name: place.name, at: place.at };
      // Offices were left without a branch while the start was unknown.
      const stops = trip.stops.map((s) => {
        if (s.isNearby || s.place) return s;
        const { place, hours } = createStop(s.kind, { ...tripDefaults(), start });
        return { ...s, place, ...(s.hoursFrom === 'usual' ? { hours } : {}) };
      });
      saveTrip({ ...trip, start, stops });
      if (!home) changeSettings({ home: start });
    }
    goBack();
  };

  const find = async () => {
    setSearch({ state: 'busy' });
    try {
      setSearch({ state: 'found', places: await searchPlaces(words, trip.start?.at ?? home?.at) });
    } catch {
      setSearch({ state: 'failed' });
    }
  };

  const pickHere = async () => {
    if (isLocating) return;
    setProblem(null);
    setLocating(true);
    const result = await currentPlace(text.place.hereName);
    setLocating(false);
    if (result.ok) choose(result.place);
    else setProblem(result.reason === 'denied' ? text.place.denied : text.place.off);
  };

  return (
    <Screen title={text.place.title} tint={color.sky}>
      <Row>
        <TextInput
          accessibilityLabel={text.place.search}
          placeholder={text.place.search}
          placeholderTextColor="#5F5D8C"
          value={words}
          onChangeText={setWords}
          onSubmitEditing={() => void find()}
          returnKeyType="search"
          maxLength={100}
          style={[shared.input, { flex: 1.2 }]}
        />
        <Button
          label={search.state === 'busy' ? text.place.searching : text.place.go}
          isDisabled={search.state === 'busy' || words.trim().length < 3}
          onPress={() => void find()}
          size={13}
          tint={color.yellow}
        />
      </Row>
      {search.state === 'failed' ? <Notice>{text.place.offline}</Notice> : null}
      {search.state === 'found' ? (
        <>
          <Body size={15}>
            {search.places.length > 0
              ? `${text.place.results}. ${text.place.credit}`
              : text.place.none}
          </Body>
          {search.places.map((place) => (
            <Card key={`${place.at.lat},${place.at.lng}`} onPress={() => choose(place, place)}>
              <Sign size={16}>{place.name}</Sign>
            </Card>
          ))}
        </>
      ) : null}

      {stop ? (
        <Card
          tint={color.green}
          onPress={() => {
            saveTrip({
              ...trip,
              stops: trip.stops.map((s) =>
                s.id === stop.id ? { ...s, isNearby: true, place: null } : s,
              ),
            });
            goBack();
          }}
        >
          <Sign size={17}>{text.common.nearby}</Sign>
        </Card>
      ) : null}
      <Card tint={color.green} onPress={() => void pickHere()}>
        <Sign size={17}>{isLocating ? text.place.locating : text.place.here}</Sign>
      </Card>
      {problem ? <Notice>{problem}</Notice> : null}

      <Body size={15}>{text.place.list}</Body>
      {ready.map((place) => (
        <Card
          key={place.name}
          onPress={() =>
            choose(place, {
              phone: null,
              hours: near.find((branch) => branch.name === place.name)?.hours ?? null,
              hoursFrom: 'usual',
            })
          }
        >
          <Sign size={16}>{place.name}</Sign>
        </Card>
      ))}
    </Screen>
  );
}
