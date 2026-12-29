import { router } from 'expo-router';
import { type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ai } from '@/services/ai';
import { MODEL } from '@/services/ai.types';
import { useAiStatus, useText } from '@/state/hooks';
import { useApp } from '@/state/store';
import {
  Body,
  Button,
  Card,
  Row,
  Screen,
  Sign,
  styles as shared,
  useConfirm,
} from '@/ui/components';
import { color } from '@/ui/theme';

export default function SettingsScreen() {
  const text = useText();
  const words = text.settings;
  const settings = useApp((state) => state.settings);
  const change = useApp((state) => state.changeSettings);
  const deleteEverything = useApp((state) => state.deleteEverything);
  const status = useAiStatus();
  const confirm = useConfirm(words.deleteAsk, words.deleteYes, () => void deleteEverything());

  const aiNote =
    status.state === 'unsupported'
      ? words.aiUnsupported
      : status.state === 'failed'
        ? words.aiFailed[status.reason]
        : status.state === 'downloading'
          ? words.aiProgress(status.progress)
          : words.aiNote(MODEL.sizeLabel);

  return (
    <Screen
      title={words.title}
      tint={color.sky}
      footer={
        <Row>
          <Button
            label={words.delete}
            onPress={confirm.ask}
            tint={color.red}
            labelTint={color.white}
          />
        </Row>
      }
    >
      <Toggle
        title={words.ai}
        note={aiNote}
        badge={status.state === 'ready' ? words.aiReady : words.recommended}
        isOn={settings.isAiOn && status.state === 'ready'}
        isDisabled={status.state !== 'ready'}
        onPress={() => change({ isAiOn: !settings.isAiOn })}
      >
        {status.state === 'missing' || status.state === 'failed' ? (
          <Row>
            <Button
              label={`${words.aiGet}, ${MODEL.sizeLabel}`}
              size={15}
              tint={color.yellow}
              onPress={() => void ai.download()}
            />
          </Row>
        ) : status.state === 'downloading' ? (
          <Row>
            <Button label={words.aiStop} size={15} onPress={ai.cancelDownload} />
          </Row>
        ) : status.state === 'ready' ? (
          <Row>
            <Button label={words.aiRemove} size={15} onPress={() => void ai.remove()} />
          </Row>
        ) : null}
      </Toggle>
      <Toggle
        title={words.map}
        note={words.mapNote}
        badge={words.recommended}
        isOn={settings.is3D}
        onPress={() => change({ is3D: !settings.is3D })}
      />
      <Toggle
        title={words.roads}
        note={words.roadsNote}
        badge={words.recommended}
        isOn={settings.usesRoadTimes}
        onPress={() => change({ usesRoadTimes: !settings.usesRoadTimes })}
      />
      <Toggle
        title={words.voice}
        note={words.voiceNote}
        isOn={settings.isVoiceOn}
        onPress={() => change({ isVoiceOn: !settings.isVoiceOn })}
      />
      <Toggle
        title={words.english}
        note={words.englishNote}
        isOn={settings.language === 'en'}
        onPress={() => change({ language: settings.language === 'en' ? 'fil' : 'en' })}
      />
      <Card tint={color.yellow} label={text.values.open} onPress={() => router.push('/values')}>
        <Sign size={19}>{text.values.open}</Sign>
        <Body size={15}>{text.values.openNote}</Body>
      </Card>
      <Body>{words.privacy}</Body>
      {confirm.dialog}
    </Screen>
  );
}

interface ToggleProps {
  title: string;
  note: string;
  badge?: string;
  isOn: boolean;
  isDisabled?: boolean;
  onPress: () => void;
  children?: ReactNode;
}

function Toggle({ title, note, badge, isOn, isDisabled = false, onPress, children }: ToggleProps) {
  return (
    <View style={[shared.card, styles.box]}>
      <Pressable
        accessibilityRole="switch"
        accessibilityLabel={title}
        accessibilityState={{ checked: isOn, disabled: isDisabled }}
        aria-checked={isOn}
        disabled={isDisabled}
        onPress={onPress}
        style={styles.toggle}
      >
        <View style={shared.fill}>
          <Sign size={19}>{title}</Sign>
          <Body size={15}>{note}</Body>
          {badge ? (
            <View style={styles.badge}>
              <Body size={13}>{badge}</Body>
            </View>
          ) : null}
        </View>
        <View
          style={[
            styles.track,
            {
              backgroundColor: isOn ? color.green : color.chrome,
              justifyContent: isOn ? 'flex-end' : 'flex-start',
            },
          ]}
        >
          <View style={styles.knob} />
        </View>
      </Pressable>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 10, backgroundColor: color.white },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  badge: {
    alignSelf: 'flex-start',
    marginTop: 6,
    paddingHorizontal: 8,
    paddingTop: 3,
    backgroundColor: color.yellow,
    borderWidth: 2,
    borderColor: color.ink,
  },
  track: {
    width: 62,
    height: 36,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 2,
    borderWidth: 4,
    borderColor: color.ink,
    borderRadius: 18,
  },
  knob: { width: 24, height: 24, borderRadius: 12, backgroundColor: color.ink },
});
