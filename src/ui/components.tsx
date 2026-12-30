import { type ReactNode, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  type StyleProp,
  StyleSheet,
  Text as NativeText,
  TextInput,
  type TextProps,
  type TextStyle,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { formatMinute } from '@/engine';
import { goBack, useText } from '@/state/hooks';
import { color, font, screen, space } from './theme';

type LabelProps = TextProps & { size?: number; tint?: string; align?: TextStyle['textAlign'] };

/** Signboard lettering. */
export function Sign({ size = 20, tint = color.ink, align, style, ...props }: LabelProps) {
  const { width } = useWindowDimensions();
  // Big lettering shrinks on narrow phones. Small lettering stays readable.
  // Android stops the app on a size of 0, so there is a lower limit.
  const shrink = Math.min(1, Math.max(0.75, width / screen.designWidth));
  const fontSize = size < 28 ? size : size * shrink;
  return (
    <NativeText
      maxFontSizeMultiplier={1.2}
      {...props}
      style={[
        {
          fontFamily: font.display,
          fontSize,
          lineHeight: fontSize * 1.18,
          color: tint,
          textAlign: align,
        },
        style,
      ]}
    />
  );
}

export function Body({ size = 17, tint = color.ink, align, style, ...props }: LabelProps) {
  return (
    <NativeText
      maxFontSizeMultiplier={1.4}
      {...props}
      style={[
        {
          fontFamily: font.bold,
          fontSize: size,
          lineHeight: size * 1.35,
          color: tint,
          textAlign: align,
        },
        style,
      ]}
    />
  );
}

interface ScreenProps {
  title?: string;
  back?: string;
  tint: string;
  /** White title for dark backgrounds. */
  isDark?: boolean;
  footer?: ReactNode;
  right?: ReactNode;
  children: ReactNode;
}

export function Screen({ title, tint, isDark = false, footer, right, children }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const text = useText();
  const isShort = height < screen.short;
  const buttons = footer ? (
    <View
      style={[styles.footer, styles.column, { paddingBottom: Math.max(insets.bottom, 12) + 8 }]}
    >
      {footer}
    </View>
  ) : null;
  return (
    <View style={[styles.screen, { backgroundColor: tint, paddingTop: insets.top }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <View style={[styles.header, styles.column]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={text.common.back}
          onPress={goBack}
          style={styles.back}
        >
          <Svg width={22} height={22} viewBox="0 0 24 24">
            <Path d="M15 4l-8 8 8 8" fill="none" stroke={color.ink} strokeWidth={3} />
          </Svg>
        </Pressable>
        <Sign
          accessibilityRole="header"
          size={24}
          tint={isDark ? color.white : color.ink}
          numberOfLines={2}
          adjustsFontSizeToFit
          style={styles.title}
        >
          {title}
        </Sign>
        {right}
      </View>
      <ScrollView
        style={styles.fill}
        contentContainerStyle={[styles.content, styles.column]}
        keyboardShouldPersistTaps="handled"
      >
        {children}
        {/* In split screen, fixed buttons would leave no room to read. */}
        {isShort ? buttons : null}
      </ScrollView>
      {isShort ? null : buttons}
    </View>
  );
}

const DOUBLE_TAP_MS = 400;

/** Room for the longest word at the largest text, so words never break in the middle. */
const LETTER_WIDTH = 0.8 * 1.2;
const roomFor = (label: string, size: number): number =>
  Math.max(...label.split(/[\s-]+/).map((word) => word.length)) * size * LETTER_WIDTH + 24;

interface ButtonProps {
  label: string;
  onPress: () => void;
  tint?: string;
  labelTint?: string;
  grow?: number;
  size?: number;
  isDisabled?: boolean;
  /** For buttons that switch something on and off. */
  isSelected?: boolean;
  icon?: ReactNode;
}

export function Button({
  label,
  onPress,
  tint = color.white,
  labelTint = color.ink,
  grow = 1,
  size = 17,
  isDisabled = false,
  isSelected,
  icon,
}: ButtonProps) {
  // A quick second tap would land on whatever this button became.
  const lastPress = useRef(0);
  const press = () => {
    const now = Date.now();
    if (Math.abs(now - lastPress.current) < DOUBLE_TAP_MS) return;
    lastPress.current = now;
    onPress();
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, selected: isSelected }}
      aria-pressed={isSelected}
      disabled={isDisabled}
      onPress={press}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: tint,
          flexGrow: grow,
          minWidth: roomFor(label, size) + (icon ? 30 : 0),
          opacity: isDisabled ? 0.45 : pressed ? 0.8 : 1,
        },
      ]}
    >
      {icon}
      <Sign size={size} tint={labelTint} align="center" numberOfLines={3} style={styles.shrink}>
        {label}
      </Sign>
    </Pressable>
  );
}

/** Side by side, or under each other when there is no room. */
export const Row = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => (
  <View style={[styles.row, style]}>{children}</View>
);

interface CardProps {
  tint?: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  label?: string;
  isSelected?: boolean;
}

/** Outlined box. Becomes a button when `onPress` is given. */
export function Card({
  tint = color.white,
  children,
  style,
  onPress,
  label,
  isSelected,
}: CardProps) {
  const look = [styles.card, { backgroundColor: tint }, style];
  if (!onPress) return <View style={look}>{children}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={isSelected === undefined ? undefined : { selected: isSelected }}
      onPress={onPress}
      style={({ pressed }) => [look, pressed && styles.pressed]}
    >
      {children}
    </Pressable>
  );
}

interface CheckProps {
  title: string;
  note?: string;
  state?: string;
  isOn: boolean;
  onPress: () => void;
}

export function Check({ title, note, state, isOn, onPress }: CheckProps) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={title}
      accessibilityState={{ checked: isOn }}
      aria-checked={isOn}
      onPress={onPress}
      style={[styles.card, styles.check, { backgroundColor: isOn ? color.green : color.white }]}
    >
      <View style={[styles.dot, isOn && { backgroundColor: color.ink }]} />
      <View style={styles.fill}>
        <Sign size={18}>{title}</Sign>
        {note ? <Body size={15}>{note}</Body> : null}
        {state ? <Body size={15}>{state}</Body> : null}
      </View>
    </Pressable>
  );
}

interface StepperProps {
  label: string;
  value: string;
  onLess: () => void;
  onMore: () => void;
}

export function Stepper({ label, value, onLess, onMore }: StepperProps) {
  const text = useText();
  const side = (sign: string, name: string, onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}: ${label}`}
      onPress={onPress}
      style={styles.step}
    >
      <Body size={26} tint={color.white} style={styles.stepSign}>
        {sign}
      </Body>
    </Pressable>
  );
  return (
    <View style={styles.field}>
      <Body size={16} style={styles.fieldLabel}>
        {label}
      </Body>
      <View style={styles.stepper}>
        {side('−', text.common.less, onLess)}
        <Sign size={14} align="center" numberOfLines={3} style={styles.fill}>
          {value}
        </Sign>
        {side('+', text.common.more, onMore)}
      </View>
    </View>
  );
}

interface NameFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  size?: number;
}

/** Can be emptied while typing. The last real name is kept until a new one is written. */
export function NameField({ label, value, onChange, size = 18 }: NameFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <TextInput
      accessibilityLabel={label}
      value={draft ?? value}
      maxLength={60}
      onChangeText={(text) => {
        setDraft(text);
        if (text.trim()) onChange(text.trim());
      }}
      onBlur={() => setDraft(null)}
      style={[styles.input, { fontSize: size }]}
    />
  );
}

interface AmountFieldProps {
  label: string;
  /** Null shows the placeholder. */
  value: number | null;
  onChange: (value: number | null) => void;
  placeholder?: string;
  max?: number;
}

export function AmountField({
  label,
  value,
  onChange,
  placeholder = '0',
  max = 999_999,
}: AmountFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <View style={styles.field}>
      <Body size={16} style={styles.fieldLabel}>
        {label}
      </Body>
      <TextInput
        accessibilityLabel={label}
        inputMode="decimal"
        value={draft ?? (value === null ? '' : String(value))}
        placeholder={placeholder}
        placeholderTextColor="#5F5D8C"
        maxLength={9}
        onChangeText={(text) => {
          const clean = text.replace(/[^\d.]/g, '');
          setDraft(clean);
          const amount = Number(clean);
          if (clean === '') onChange(null);
          else if (Number.isFinite(amount)) onChange(Math.min(max, amount));
        }}
        onBlur={() => setDraft(null)}
        style={styles.input}
      />
    </View>
  );
}

interface TimeStepperProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  step?: number;
  min?: number;
  max?: number;
}

export function TimeStepper({
  label,
  value,
  onChange,
  step = 15,
  min = 0,
  max = 1440,
}: TimeStepperProps) {
  const move = (by: number) => {
    const snapped = by > 0 ? Math.floor(value / step) * step : Math.ceil(value / step) * step;
    onChange(Math.min(max, Math.max(min, snapped + by)));
  };
  return (
    <Stepper
      label={label}
      value={formatMinute(value, true)}
      onLess={() => move(-step)}
      onMore={() => move(step)}
    />
  );
}

/** Row of punched half circles along the edge of a ticket. */
export function TicketEdge({ behind, isTop = false }: { behind: string; isTop?: boolean }) {
  return (
    <View style={[styles.edge, { alignItems: isTop ? 'flex-start' : 'flex-end' }]} aria-hidden>
      {Array.from({ length: 18 }, (_, index) => (
        <View
          key={index}
          style={{
            width: 12,
            height: 6,
            backgroundColor: behind,
            borderBottomLeftRadius: isTop ? 6 : 0,
            borderBottomRightRadius: isTop ? 6 : 0,
            borderTopLeftRadius: isTop ? 0 : 6,
            borderTopRightRadius: isTop ? 0 : 6,
          }}
        />
      ))}
    </View>
  );
}

interface ConfirmProps {
  question: string;
  yes: string;
  isOpen: boolean;
  onYes: () => void;
  onNo: () => void;
}

export function Confirm({ question, yes, isOpen, onYes, onNo }: ConfirmProps) {
  const text = useText();
  return (
    <Modal visible={isOpen} transparent animationType="fade" onRequestClose={onNo}>
      <View style={styles.shade}>
        <View style={[styles.card, styles.column, styles.dialog]} accessibilityViewIsModal>
          <Body size={19} accessibilityRole="alert">
            {question}
          </Body>
          <Row>
            <Button label={text.common.cancel} onPress={onNo} />
            <Button label={yes} onPress={onYes} tint={color.red} labelTint={color.white} />
          </Row>
        </View>
      </View>
    </Modal>
  );
}

/** Asks before doing something that cannot be undone. */
export function useConfirm(question: string, yes: string, onYes: () => void) {
  const [isOpen, setOpen] = useState(false);
  return {
    ask: () => setOpen(true),
    dialog: (
      <Confirm
        question={question}
        yes={yes}
        isOpen={isOpen}
        onNo={() => setOpen(false)}
        onYes={() => {
          setOpen(false);
          onYes();
        }}
      />
    ),
  };
}

export const Notice = ({ children }: { children: ReactNode }) => (
  <View style={[styles.card, styles.notice]} accessibilityLiveRegion="polite">
    <Body size={16}>{children}</Body>
  </View>
);

export function Missing() {
  const text = useText();
  return (
    <Screen title="" tint={color.yellow}>
      <Notice>{text.common.notFound}</Notice>
    </Screen>
  );
}

interface NoPlanProps {
  tripId: string;
  /** False while a place or start is still missing. */
  isComplete: boolean;
}

/** Shown instead of a plan, with a way to continue. */
export function NoPlan({ tripId, isComplete }: NoPlanProps) {
  const text = useText();
  const words = text.noPlan;
  return (
    <Screen
      title={words.title}
      tint={color.red}
      isDark
      footer={
        <Row>
          <Button label={text.ticket.edit} onPress={() => router.replace(`/build/${tripId}`)} />
          {isComplete ? (
            <Button
              label={text.ticket.fix}
              tint={color.yellow}
              onPress={() => router.replace(`/fix/${tripId}`)}
            />
          ) : null}
        </Row>
      }
    >
      <Notice>{isComplete ? words.note : words.unfinished}</Notice>
    </Screen>
  );
}

export const styles = StyleSheet.create({
  screen: { flex: 1 },
  fill: { flex: 1 },
  shrink: { flexShrink: 1 },
  /** Keeps lines readable on tablets. */
  column: { width: '100%', maxWidth: screen.column, alignSelf: 'center' },
  field: { flexGrow: 1, flexShrink: 1, flexBasis: 170 },
  pressed: { opacity: 0.8 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: space.edge,
    paddingBottom: 12,
  },
  title: { flex: 1, paddingTop: 4 },
  back: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.white,
    borderWidth: 3,
    borderColor: color.ink,
  },
  content: { paddingHorizontal: space.edge, paddingBottom: 24, gap: space.gap, flexGrow: 1 },
  footer: { paddingHorizontal: space.edge, paddingTop: 10, gap: space.gap },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.gap },
  button: {
    flexBasis: 0,
    minHeight: 60,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    paddingTop: 12,
    paddingBottom: 8,
    borderWidth: 4,
    borderColor: color.ink,
  },
  card: {
    borderWidth: 3,
    borderColor: color.ink,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 9,
  },
  check: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64 },
  dot: { width: 32, height: 32, borderRadius: 16, borderWidth: 4, borderColor: color.ink },
  fieldLabel: { marginBottom: 6 },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    borderWidth: 3,
    borderColor: color.ink,
    backgroundColor: color.white,
  },
  step: {
    width: 44,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.ink,
  },
  stepSign: { lineHeight: 34 },
  edge: {
    height: 8,
    flexDirection: 'row',
    justifyContent: 'space-around',
    backgroundColor: color.pink,
    overflow: 'hidden',
  },
  shade: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(23,21,92,0.7)' },
  dialog: { backgroundColor: color.white, gap: 16, paddingVertical: 18 },
  notice: { backgroundColor: color.white },
  input: {
    minWidth: 130,
    minHeight: 54,
    paddingHorizontal: 12,
    borderWidth: 3,
    borderColor: color.ink,
    backgroundColor: color.white,
    color: color.ink,
    fontFamily: font.bold,
    fontSize: 18,
  },
});
