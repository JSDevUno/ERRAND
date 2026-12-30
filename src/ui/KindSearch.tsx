import { useEffect, useRef, useState } from 'react';
import { TextInput } from 'react-native';

import type { Kind } from '@/rules/schema';
import { type KindPlace, searchAreas, searchKind } from '@/services/kindSearch';
import { currentPlace } from '@/services/location';
import { useText } from '@/state/hooks';
import { useApp } from '@/state/store';
import type { Place } from '@/trip/model';
import { Body, Button, Card, Notice, Row, Sign, styles as shared } from './components';
import { color } from './theme';

const PAGE = 12;

type List = { state: 'idle' | 'busy' | 'failed' } | { state: 'found'; places: KindPlace[] };
type Areas =
  | { state: 'closed' | 'open' | 'busy' | 'failed' }
  | { state: 'noLocation'; note: string }
  | { state: 'found'; areas: Place[] };

interface Props {
  kind: Kind;
  /** Where to look first. Null when no place is known yet. */
  around: Place | null;
  onChoose: (place: KindPlace) => void;
  /** The search could not be reached, so another way to choose is needed. */
  onFail: () => void;
}

/** Real places of one kind: the closest ones, or the ones with a name. */
export function KindSearch({ kind, around, onChoose, onFail }: Props) {
  const text = useText();
  const words = text.kindSearch;
  const language = useApp((state) => state.settings.language);
  const kindName = kind.name[language];
  const [center, setCenter] = useState(around);
  const [query, setQuery] = useState('');
  const [list, setList] = useState<List>({ state: 'idle' });
  const [shownCount, setShownCount] = useState(PAGE);
  const [area, setArea] = useState('');
  const [areas, setAreas] = useState<Areas>({ state: around ? 'closed' : 'open' });
  /** Only the newest search may change the screen. */
  const latest = useRef(0);

  const find = async (where: Place, name: string) => {
    const mine = (latest.current += 1);
    setList({ state: 'busy' });
    const next = await searchKind(kind, where.at, name).then(
      (places): List => ({ state: 'found', places }),
      (): List => ({ state: 'failed' }),
    );
    if (mine !== latest.current) return;
    setShownCount(PAGE);
    setList(next);
    if (next.state === 'failed') onFail();
  };
  const moveTo = (where: Place) => {
    setCenter(where);
    setAreas({ state: 'closed' });
    setArea('');
    void find(where, query);
  };
  const findArea = async () => {
    setAreas({ state: 'busy' });
    try {
      const found = await searchAreas(area);
      const [only, ...others] = found;
      if (only && others.length === 0) moveTo(only);
      else setAreas({ state: 'found', areas: found });
    } catch {
      setAreas({ state: 'failed' });
    }
  };

  const searchHere = async () => {
    setAreas({ state: 'busy' });
    const here = await currentPlace(text.place.hereName);
    if (here.ok) return moveTo(here.place);
    setAreas({
      state: 'noLocation',
      note: here.reason === 'denied' ? words.denied : text.place.off,
    });
  };

  const hasStarted = useRef(false);
  useEffect(() => {
    if (hasStarted.current || !center) return;
    hasStarted.current = true;
    void find(center, '');
    // The closest places are listed once, when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const search = () => center && void find(center, query);
  const isBusy = list.state === 'busy';
  return (
    <>
      <Row>
        <TextInput
          accessibilityLabel={words.search(kindName)}
          placeholder={words.search(kindName)}
          placeholderTextColor="#5F5D8C"
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={search}
          returnKeyType="search"
          maxLength={100}
          style={[shared.input, { flex: 2 }]}
        />
        <Button
          label={isBusy ? text.place.searching : text.place.go}
          isDisabled={isBusy || !center}
          onPress={search}
          size={13}
          tint={color.yellow}
        />
      </Row>

      {areas.state === 'closed' && center ? (
        <Card tint={color.yellow} onPress={() => setAreas({ state: 'open' })}>
          <Sign size={16}>{words.near(center.name)}</Sign>
          <Body size={14}>{words.change}</Body>
        </Card>
      ) : (
        <>
          <Row>
            <TextInput
              accessibilityLabel={words.where}
              placeholder={words.where}
              placeholderTextColor="#5F5D8C"
              value={area}
              onChangeText={setArea}
              onSubmitEditing={() => area.trim().length >= 3 && void findArea()}
              returnKeyType="search"
              maxLength={60}
              style={[shared.input, { flex: 2 }]}
            />
            <Button
              label={words.go}
              isDisabled={areas.state === 'busy' || area.trim().length < 3}
              onPress={() => void findArea()}
              size={13}
              tint={color.yellow}
            />
          </Row>
          <Card tint={color.green} onPress={() => areas.state !== 'busy' && void searchHere()}>
            <Sign size={16}>{areas.state === 'busy' ? text.place.searching : words.nearMe}</Sign>
          </Card>
        </>
      )}
      {areas.state === 'noLocation' ? <Notice>{areas.note}</Notice> : null}
      {areas.state === 'failed' ? <Notice>{text.place.offline}</Notice> : null}
      {areas.state === 'found' && areas.areas.length === 0 ? (
        <Notice>{text.place.none}</Notice>
      ) : null}
      {areas.state === 'found'
        ? areas.areas.map((found) => (
            <Card key={found.name} tint={color.yellow} onPress={() => moveTo(found)}>
              <Sign size={16}>{found.name}</Sign>
            </Card>
          ))
        : null}

      {list.state === 'failed' ? <Notice>{text.place.offline}</Notice> : null}
      {list.state === 'found' ? (
        <>
          <Body size={15}>
            {list.places.length > 0
              ? `${words.count(list.places.length)}. ${text.place.credit}`
              : text.place.none}
          </Body>
          {list.places.slice(0, shownCount).map((place) => (
            <Card key={place.mapId} onPress={() => onChoose(place)}>
              <Sign size={17}>{place.name}</Sign>
              <Body size={15}>
                {[place.where, words.km(place.km.toFixed(1))].filter(Boolean).join('. ')}
              </Body>
            </Card>
          ))}
          {list.places.length > shownCount ? (
            <Row>
              <Button
                label={text.explore.more(list.places.length - shownCount)}
                onPress={() => setShownCount(shownCount + PAGE)}
              />
            </Row>
          ) : null}
        </>
      ) : null}
    </>
  );
}
