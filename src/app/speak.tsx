import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { formatMinute } from '@/engine';
import { addPrerequisites, type Errands } from '@/language/errands';
import { readErrands } from '@/language/reader';
import { kindOf } from '@/rules/rules';
import { ai } from '@/services/ai';
import { useAiStatus, useItemName, useText } from '@/state/hooks';
import { tripDefaults, useApp } from '@/state/store';
import { createTrip } from '@/trip/trip';
import { Body, Button, Card, Notice, Row, Screen, Sign } from '@/ui/components';
import { color, font } from '@/ui/theme';

export default function Speak() {
  const text = useText();
  const itemName = useItemName();
  const language = useApp((state) => state.settings.language);
  const isAiOn = useApp((state) => state.settings.isAiOn);
  const saveTrip = useApp((state) => state.saveTrip);
  const items = useApp((state) => state.items);
  const rules = useApp((state) => state.rules);
  const aiStatus = useAiStatus();

  const [words, setWords] = useState('');
  const [isListening, setListening] = useState(false);
  const [micProblem, setMicProblem] = useState<'silent' | 'broken' | null>(null);
  /** Text written before speaking. What is heard is added after it. */
  const typed = useRef('');
  const [isReading, setReading] = useState(false);
  /** The AI's reading, kept only while the words stay the same. */
  const [aiReading, setAiReading] = useState<{ words: string; errands: Errands } | null>(null);

  const quick = useMemo(() => readErrands(words, rules), [words, rules]);
  const errands = aiReading?.words === words ? aiReading.errands : quick;
  const held = [...items.filter((item) => item.isHeld).map((item) => item.id), ...errands.has];
  const list = addPrerequisites(errands.errands, held, rules);
  /** With nothing else to go on, the words may be the name of a place to explore. */
  const name = words.trim().slice(0, 60);
  const isName = list.length === 0 && !errands.explore && name.length >= 3;
  const canUseAi = isAiOn && aiStatus.state === 'ready' && aiReading?.words !== words;

  useSpeechRecognitionEvent('start', () => setListening(true));
  useSpeechRecognitionEvent('end', () => setListening(false));
  useSpeechRecognitionEvent('error', ({ error }) => {
    setListening(false);
    if (error === 'aborted') return;
    setMicProblem(error === 'no-speech' || error === 'speech-timeout' ? 'silent' : 'broken');
  });
  useSpeechRecognitionEvent('result', (event) => {
    const heard = event.results[0]?.transcript;
    if (heard) setWords([typed.current, heard].filter(Boolean).join(' ').slice(0, 600));
  });

  // Stop listening when the user leaves this screen.
  useEffect(() => () => ExpoSpeechRecognitionModule.abort(), []);

  const talk = async () => {
    if (isListening) return ExpoSpeechRecognitionModule.stop();
    setMicProblem(null);
    typed.current = words.trim();
    try {
      const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!permission.granted || !ExpoSpeechRecognitionModule.isRecognitionAvailable()) {
        return setMicProblem('broken');
      }
      ExpoSpeechRecognitionModule.start({
        lang: language === 'fil' ? 'fil-PH' : 'en-PH',
        interimResults: true,
      });
    } catch {
      setMicProblem('broken');
    }
  };

  const readWithAi = async () => {
    setReading(true);
    const result = await ai.read(words, quick, rules);
    setAiReading({ words, errands: result.errands });
    setReading(false);
  };

  /** The AI adds its stops after the ones the rules read. */
  const isFromAi = (index: number): boolean =>
    index >= quick.errands.length && index < errands.errands.length;
  const remove = (index: number) =>
    setAiReading({
      words,
      errands: { ...errands, errands: errands.errands.filter((_, other) => other !== index) },
    });

  const next = () => {
    const trip = createTrip(errands, tripDefaults());
    saveTrip(trip);
    router.replace(`/build/${trip.id}`);
    // Places to visit are chosen first. Going back then leads to the trip.
    const area = errands.explore ?? (list.length === 0 ? { place: name, interests: [] } : null);
    if (!area) return;
    const { place: q, interests } = area;
    router.push({
      pathname: '/explore/[id]',
      params: { id: trip.id, q, likes: interests.join(',') },
    });
  };

  return (
    <Screen
      title={text.speak.title}
      tint={color.indigo}
      isDark
      footer={
        <>
          {canUseAi && words.trim() ? (
            <Row>
              <Button
                label={isReading ? text.speak.reading : text.speak.useAi}
                isDisabled={isReading}
                onPress={() => void readWithAi()}
                tint={color.sky}
              />
            </Row>
          ) : null}
          <Row>
            <Button
              label={isName ? text.explore.look(name) : text.speak.next}
              size={isName ? 15 : 17}
              isDisabled={(list.length === 0 && !errands.explore && !isName) || isReading}
              onPress={next}
              tint={color.red}
              labelTint={color.white}
            />
          </Row>
        </>
      }
    >
      <View style={styles.box}>
        <Body size={16} style={styles.label}>
          {text.speak.label}
        </Body>
        <TextInput
          accessibilityLabel={text.speak.label}
          multiline
          value={words}
          onChangeText={setWords}
          placeholder={text.speak.placeholder}
          placeholderTextColor="#5F5D8C"
          maxLength={600}
          style={styles.input}
        />
        <Row style={styles.actions}>
          <Button
            label={isListening ? text.speak.listening : text.speak.talk}
            onPress={() => void talk()}
            tint={isListening ? color.red : color.yellow}
            labelTint={isListening ? color.white : color.ink}
          />
          <Button
            label={text.speak.clear}
            onPress={() => {
              typed.current = '';
              setWords('');
            }}
          />
        </Row>
      </View>
      {micProblem ? (
        <Notice>{micProblem === 'silent' ? text.speak.nothingHeard : text.speak.noMic}</Notice>
      ) : null}
      <Body tint={color.white} style={styles.count} accessibilityLiveRegion="polite">
        {words.trim() ? text.speak.count(list.length) : text.speak.hint}
      </Body>
      {errands.explore ? (
        <Card tint={color.green} style={styles.errand}>
          <Sign size={19} style={styles.name}>
            {text.explore.tripName(errands.explore.place)}
          </Sign>
          <Body size={15} style={styles.note}>
            {rules.explore.interests
              .filter(({ id }) => errands.explore?.interests.includes(id))
              .map((interest) => interest.name[language])
              .join(', ') || text.explore.next}
          </Body>
        </Card>
      ) : null}
      {list.map((errand, index) => (
        <Card
          key={`${errand.kind}-${index}`}
          tint={errand.neededBy ? color.yellow : color.white}
          style={styles.errand}
        >
          <Sign size={19} style={styles.name}>
            {errand.title ?? kindOf(rules, errand.kind).name[language]}
          </Sign>
          <View style={styles.note}>
            <Body size={15}>
              {isFromAi(index)
                ? text.speak.byAi
                : errand.neededBy
                  ? text.speak.neededFor(itemName(errand.neededBy))
                  : errand.at !== null
                    ? text.speak.at(formatMinute(errand.at, true))
                    : errand.must
                      ? text.speak.said
                      : text.speak.optional}
            </Body>
            {isFromAi(index) ? (
              <Row>
                <Button label={text.speak.remove} size={13} onPress={() => remove(index)} />
              </Row>
            ) : null}
          </View>
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  box: { backgroundColor: color.white, borderWidth: 4, borderColor: color.ink },
  label: { paddingHorizontal: 14, paddingTop: 10 },
  input: {
    minHeight: 124,
    paddingHorizontal: 14,
    paddingVertical: 6,
    textAlignVertical: 'top',
    color: color.ink,
    fontFamily: font.bold,
    fontSize: 20,
    lineHeight: 27,
  },
  actions: { gap: 0, margin: -4, marginTop: 0 },
  count: { marginTop: 6 },
  errand: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { flex: 1 },
  note: { width: '45%', gap: 6 },
});
