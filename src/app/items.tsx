import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { useItemName, useText } from '@/state/hooks';
import { useApp } from '@/state/store';
import { Body, Button, Card, Check, Row, Screen, styles as shared } from '@/ui/components';
import { color } from '@/ui/theme';

export default function Items() {
  const text = useText();
  const words = text.itemsScreen;
  const items = useApp((state) => state.items);
  const setHeld = useApp((state) => state.setHeld);
  const addItem = useApp((state) => state.addItem);
  const itemName = useItemName();
  const deleteItem = useApp((state) => state.deleteItem);
  const [name, setName] = useState('');

  return (
    <Screen title={words.title} tint={color.pink}>
      <Body>{words.intro}</Body>
      {items.map((item) => (
        <Row key={item.id}>
          <View style={shared.fill}>
            <Check
              title={itemName(item.id)}
              state={item.isHeld ? words.have : words.no}
              isOn={item.isHeld}
              onPress={() => setHeld(item.id, !item.isHeld)}
            />
          </View>
          {item.name === null ? null : (
            <Card
              label={text.common.remove(item.name)}
              onPress={() => deleteItem(item.id)}
              style={styles.remove}
            >
              <Body>✕</Body>
            </Card>
          )}
        </Row>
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

const styles = StyleSheet.create({ remove: { justifyContent: 'center' } });
