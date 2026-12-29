import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { TextInput } from 'react-native';

import { useItemName, useText, useTrip } from '@/state/hooks';
import { useApp } from '@/state/store';
import { Body, Button, Check, Missing, Row, Screen, styles as shared } from '@/ui/components';
import { color } from '@/ui/theme';

/** Chooses what a stop needs, or what it gives. */
export default function Needs() {
  const text = useText();
  const words = text.needsScreen;
  const itemName = useItemName();
  const open = useTrip();
  const { stop: stopId, side } = useLocalSearchParams<{ stop: string; side: string }>();
  const items = useApp((state) => state.items);
  const addItem = useApp((state) => state.addItem);
  const saveTrip = useApp((state) => state.saveTrip);
  const [name, setName] = useState('');
  const stop = open?.trip.stops.find((other) => other.id === stopId);
  if (!open || !stop) return <Missing />;

  const { trip } = open;
  const field = side === 'gives' ? 'gives' : 'needs';
  const other = field === 'gives' ? 'needs' : 'gives';
  const chosen = stop[field];
  const save = (ids: string[]) =>
    saveTrip({
      ...trip,
      stops: trip.stops.map((s) =>
        s.id === stop.id
          ? // A stop cannot need the very thing it gives.
            { ...s, [field]: ids, [other]: s[other].filter((id) => !ids.includes(id)) }
          : s,
      ),
    });

  return (
    <Screen title={words[field](stop.name)} tint={field === 'needs' ? color.pink : color.yellow}>
      <Body>{words.intro}</Body>
      {items.map((item) => (
        <Check
          key={item.id}
          title={itemName(item.id)}
          isOn={chosen.includes(item.id)}
          onPress={() =>
            save(
              chosen.includes(item.id)
                ? chosen.filter((id) => id !== item.id)
                : [...chosen, item.id].slice(0, 20),
            )
          }
        />
      ))}
      <Row>
        <TextInput
          accessibilityLabel={words.add}
          placeholder={words.add}
          placeholderTextColor="#5F5D8C"
          value={name}
          onChangeText={setName}
          maxLength={40}
          style={[shared.input, { flex: 1.6 }]}
        />
        <Button
          label={text.itemsScreen.addButton}
          size={15}
          isDisabled={!name.trim()}
          onPress={() => {
            save([...chosen, addItem(name.trim(), false)].slice(0, 20));
            setName('');
          }}
        />
      </Row>
    </Screen>
  );
}
