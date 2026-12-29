import { useState } from 'react';
import { TextInput } from 'react-native';

import { itemName } from '@/i18n';
import { useText } from '@/state/hooks';
import { useApp } from '@/state/store';
import { Body, Button, Check, Row, Screen, styles as shared } from '@/ui/components';
import { color } from '@/ui/theme';

export default function Items() {
  const text = useText();
  const words = text.itemsScreen;
  const items = useApp((state) => state.items);
  const setHeld = useApp((state) => state.setHeld);
  const addItem = useApp((state) => state.addItem);
  const [name, setName] = useState('');

  return (
    <Screen title={words.title} tint={color.pink}>
      <Body>{words.intro}</Body>
      {items.map((item) => (
        <Check
          key={item.id}
          title={itemName(item.id, item.name, text)}
          state={item.isHeld ? words.have : words.no}
          isOn={item.isHeld}
          onPress={() => setHeld(item.id, !item.isHeld)}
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
          label={words.addButton}
          size={15}
          isDisabled={!name.trim()}
          onPress={() => {
            addItem(name.trim());
            setName('');
          }}
        />
      </Row>
    </Screen>
  );
}
