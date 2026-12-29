import { StatusBar } from 'expo-status-bar';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { goBack, useText } from '@/state/hooks';
import { Body, Sign, styles as shared } from './components';
import { color } from './theme';

interface Props {
  title: string;
  is3D: boolean;
  onChange: (is3D: boolean) => void;
}

/** Floats above the map: back, trip name, and the 3D switch. */
export function MapHeader({ title, is3D, onChange }: Props) {
  const text = useText();
  const insets = useSafeAreaInsets();
  const choice = (label: string, value: boolean) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: is3D === value }}
      onPress={() => onChange(value)}
      style={[styles.choice, is3D === value && { backgroundColor: color.ink }]}
    >
      <Body tint={is3D === value ? color.white : color.ink}>{label}</Body>
    </Pressable>
  );
  return (
    <View style={[styles.bar, { top: insets.top + 12 }]}>
      <StatusBar style="dark" />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={text.common.back}
        onPress={goBack}
        style={shared.back}
      >
        <Svg width={22} height={22} viewBox="0 0 24 24">
          <Path d="M15 4l-8 8 8 8" fill="none" stroke={color.ink} strokeWidth={3} />
        </Svg>
      </Pressable>
      <View style={styles.title}>
        <Sign accessibilityRole="header" size={18} numberOfLines={1}>
          {title}
        </Sign>
      </View>
      <View style={styles.switch}>
        {choice('3D', true)}
        {choice('2D', false)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 14,
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    flex: 1,
    height: 48,
    justifyContent: 'center',
    paddingHorizontal: 10,
    paddingTop: 4,
    backgroundColor: color.white,
    borderWidth: 3,
    borderColor: color.ink,
  },
  switch: {
    flexDirection: 'row',
    borderWidth: 3,
    borderColor: color.ink,
    backgroundColor: color.white,
  },
  choice: { width: 48, height: 42, alignItems: 'center', justifyContent: 'center' },
});
