import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Linking, TextInput, View } from 'react-native';

import { MAX_STOPS, weekday } from '@/engine';
import { type AreaIndex, loadIndex, loadList, type LoadedList } from '@/services/explore';
import { placeUrl } from '@/services/googleMaps';
import { parseOpeningHours } from '@/services/openingHours';
import { useText, useTrip } from '@/state/hooks';
import { emptyTrip, savedFiles, todayDate, tripDefaults, useApp } from '@/state/store';
import {
  type Area,
  findAreas,
  named,
  interestsIn,
  kmFrom,
  type Sight,
  sightKey,
  sightsFor,
  stopFromSight,
} from '@/trip/explore';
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
import { longDay } from '@/ui/format';
import { color } from '@/ui/theme';

const PAGE = 20;

type Params = { id: string; q?: string; likes?: string };
type Search =
  | { state: 'idle' | 'busy' | 'offline' }
  | { state: 'none'; words: string; index: AreaIndex; similar: readonly Area[] }
  | { state: 'choose'; words: string; index: AreaIndex; areas: readonly Area[] }
  | { state: 'found'; area: Area; list: LoadedList };

export default function ExploreRoute() {
  const { id, q, likes } = useLocalSearchParams<Params>();
  return id === 'new' ? <NewTrip q={q} likes={likes} /> : <Explore />;
}

/** Makes an empty trip first, so chosen places have somewhere to go. */
function NewTrip({ q = '', likes = '' }: Omit<Params, 'id'>) {
  const isMade = useRef(false);
  useEffect(() => {
    if (isMade.current) return;
    isMade.current = true;
    router.replace({ pathname: '/explore/[id]', params: { id: emptyTrip().id, q, likes } });
  }, [q, likes]);
  return null;
}

/** Finds an area by name, then lists places to visit there. */
function Explore() {
  const text = useText();
  const words = text.explore;
  const open = useTrip();
  const { q = '', likes = '' } = useLocalSearchParams<Params>();
  const language = useApp((state) => state.settings.language);
  const rules = useApp((state) => state.rules);
  const saveTrip = useApp((state) => state.saveTrip);
  const [query, setQuery] = useState(q);
  const [search, setSearch] = useState<Search>({ state: 'idle' });
  const [liked, setLiked] = useState<readonly string[]>(likes.split(',').filter(Boolean));
  const [picked, setPicked] = useState<readonly Sight[]>([]);
  const [filter, setFilter] = useState('');
  const [shownCount, setShownCount] = useState(PAGE);
  /** Only the newest search may change the screen. */
  const latest = useRef(0);

  const run = async (job: () => Promise<Search>) => {
    const mine = (latest.current += 1);
    setSearch({ state: 'busy' });
    const result = await job().catch((): Search => ({ state: 'offline' }));
    if (mine === latest.current) setSearch(result);
  };
  const openArea = async (area: Area, index: AreaIndex): Promise<Search> => {
    const list = await loadList(area, index, savedFiles);
    setShownCount(PAGE);
    setFilter('');
    return { state: 'found', area, list };
  };
  const find = (name: string) =>
    run(async () => {
      const { refreshDays } = rules.explore;
      const index = await loadIndex(savedFiles, { today: todayDate(), refreshDays });
      const { areas, similar } = findAreas(name, index.areas);
      const [first, ...others] = areas;
      if (!first) return { state: 'none', words: name, index, similar };
      if (others.length > 0) return { state: 'choose', words: name, index, areas };
      return openArea(first, index);
    });

  const hasStarted = useRef(false);
  useEffect(() => {
    if (hasStarted.current || q.trim().length < 3) return;
    hasStarted.current = true;
    void find(q);
    // Only the words the screen was opened with start a search by themselves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!open) return <Missing />;
  const { trip } = open;
  const room = MAX_STOPS - trip.stops.length;

  const toggle = (sight: Sight) => {
    const key = sightKey(sight);
    const isPicked = picked.some((other) => sightKey(other) === key);
    if (isPicked) setPicked(picked.filter((other) => sightKey(other) !== key));
    else if (picked.length < room) setPicked([...picked, sight]);
  };
  const add = () => {
    const defaults = { ...tripDefaults(), start: trip.start };
    const isListed = (stop: { name: string }) =>
      trip.stops.some((other) => other.name === stop.name);
    const stops = picked
      .map((sight) => stopFromSight(sight, defaults))
      .filter((stop) => !isListed(stop));
    const isFirst = trip.stops.length === 0 && search.state === 'found';
    saveTrip({
      ...trip,
      name: isFirst ? words.tripName(search.area.name).slice(0, 60) : trip.name,
      stops: [...trip.stops, ...stops],
    });
    router.dismissTo(`/build/${trip.id}`);
  };
  const askGoogle = (name: string, question = words.googleQuery(name)) => (
    <Row>
      <Button
        label={words.google(name)}
        size={15}
        tint={color.yellow}
        onPress={() => void Linking.openURL(placeUrl(question, null))}
      />
    </Row>
  );
  const areaCards = (areas: readonly Area[], index: AreaIndex) =>
    areas.map((area) => (
      <Card key={area.id} onPress={() => void run(() => openArea(area, index))}>
        <Sign size={18}>{area.name}</Sign>
        <Body size={15}>
          {[words.type(area.type), area.inside, words.count(area.count)].filter(Boolean).join(', ')}
        </Body>
      </Card>
    ));

  return (
    <Screen
      title={words.title}
      tint={color.green}
      footer={
        picked.length > 0 ? (
          <Row>
            <Button
              label={words.add(picked.length)}
              onPress={add}
              tint={color.red}
              labelTint={color.white}
              size={20}
            />
          </Row>
        ) : null
      }
    >
      <Row>
        <TextInput
          accessibilityLabel={words.where}
          placeholder={words.where}
          placeholderTextColor="#5F5D8C"
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={() => query.trim().length >= 3 && void find(query)}
          returnKeyType="search"
          maxLength={60}
          style={[shared.input, { flex: 1.2 }]}
        />
        <Button
          label={search.state === 'busy' ? text.place.searching : text.place.go}
          isDisabled={search.state === 'busy' || query.trim().length < 3}
          onPress={() => void find(query)}
          size={13}
          tint={color.yellow}
        />
      </Row>

      {search.state === 'idle' ? <Body>{words.hint}</Body> : null}
      {search.state === 'offline' ? <Notice>{words.offline}</Notice> : null}
      {search.state === 'none' ? (
        <>
          <Notice>{words.none(search.words)}</Notice>
          {search.similar.length > 0 ? <Body>{words.similar}</Body> : null}
          {areaCards(search.similar, search.index)}
          {askGoogle(search.words)}
        </>
      ) : null}
      {search.state === 'choose' ? (
        <>
          <Body>{words.which(search.areas.length)}</Body>
          {areaCards(search.areas, search.index)}
        </>
      ) : null}
      {search.state === 'found' ? found(search.area, search.list) : null}
    </Screen>
  );

  function found(area: Area, list: LoadedList) {
    const { interests, few } = rules.explore;
    const isFiltered = filter.trim() !== '';
    // A name can be of any kind of place, not only the usual ones.
    const wanted = isFiltered && liked.length === 0 ? interests.map(({ id }) => id) : liked;
    const own = named(sightsFor(list.places, wanted, interests), filter);
    const near =
      isFiltered || own.length < few ? named(sightsFor(list.near, wanted, interests), filter) : [];
    const isEmpty = isFiltered && own.length + near.length === 0;
    const card = (sight: Sight) => {
      const isPicked = picked.some((other) => sightKey(other) === sightKey(sight));
      const interest = interests.find((other) => other.id === sight.interest);
      const week = parseOpeningHours(sight.hours);
      const facts = [
        interest?.name[language],
        words.km(kmFrom(area.at, sight).toFixed(1), area.name),
        week ? (week[weekday(trip.date)] ? null : words.closedThatDay) : words.noHours,
      ].filter(Boolean);
      return (
        <Card key={sightKey(sight)} tint={isPicked ? color.yellow : color.white}>
          <Sign size={18}>{sight.name}</Sign>
          <Body size={15}>{facts.join('. ')}</Body>
          <Row style={{ marginTop: 8 }}>
            <Button
              label={isPicked ? words.picked : words.pick}
              size={14}
              tint={isPicked ? color.ink : color.green}
              labelTint={isPicked ? color.white : color.ink}
              isDisabled={!isPicked && picked.length >= room}
              onPress={() => toggle(sight)}
            />
            <Button
              label={words.reviews}
              size={14}
              onPress={() => void Linking.openURL(placeUrl(sight.name, sight.at))}
            />
          </Row>
        </Card>
      );
    };
    return (
      <>
        <View>
          <Sign size={26} accessibilityRole="header">
            {area.name}
          </Sign>
          <Body size={15}>
            {[area.inside, words.source(longDay(list.updated, todayDate(), text))]
              .filter(Boolean)
              .join('. ')}
          </Body>
        </View>
        <Body size={16}>{words.likes}</Body>
        <Row>
          {interestsIn(list, interests).map(({ id, name }) => {
            const isOn = liked.includes(id);
            return (
              <Button
                key={id}
                label={name[language]}
                size={13}
                tint={isOn ? color.ink : color.white}
                labelTint={isOn ? color.white : color.ink}
                isSelected={isOn}
                onPress={() => {
                  setShownCount(PAGE);
                  setLiked(isOn ? liked.filter((other) => other !== id) : [...liked, id]);
                }}
              />
            );
          })}
        </Row>
        <TextInput
          accessibilityLabel={words.filter(area.name)}
          placeholder={words.filter(area.name)}
          placeholderTextColor="#5F5D8C"
          value={filter}
          onChangeText={(value) => {
            setShownCount(PAGE);
            setFilter(value);
          }}
          maxLength={60}
          style={shared.input}
        />
        {picked.length >= room ? <Notice>{text.fix.tooMany(MAX_STOPS)}</Notice> : null}
        {isEmpty ? <Notice>{words.noMatch(filter.trim())}</Notice> : null}
        {!isFiltered && own.length < few ? <Notice>{words.few(own.length)}</Notice> : null}
        {own.slice(0, shownCount).map(card)}
        {own.length > shownCount ? (
          <Row>
            <Button
              label={words.more(own.length - shownCount)}
              onPress={() => setShownCount(shownCount + PAGE)}
            />
          </Row>
        ) : null}
        {near.length > 0 ? <Sign size={20}>{words.near(area.name)}</Sign> : null}
        {near.slice(0, PAGE).map(card)}
        {isEmpty
          ? askGoogle(`${filter.trim()}, ${area.name}`, `${filter.trim()}, ${area.name}`)
          : !isFiltered && own.length < few
            ? askGoogle(area.name)
            : null}
      </>
    );
  }
}
