import { Bungee_400Regular } from '@expo-google-fonts/bungee';
import { Overpass_700Bold, Overpass_900Black } from '@expo-google-fonts/overpass';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ai } from '@/services/ai';
import { useAiStatus, useOnline, useText } from '@/state/hooks';
import { useApp } from '@/state/store';
import { Body, Button, Row, Sign } from '@/ui/components';
import { color } from '@/ui/theme';

void SplashScreen.preventAutoHideAsync();

const CLOCK_MS = 15_000;

export default function Layout() {
  const [hasFonts, fontError] = useFonts({
    Bungee_400Regular,
    Overpass_700Bold,
    Overpass_900Black,
  });
  const status = useApp((state) => state.status);
  const open = useApp((state) => state.open);
  const text = useText();
  const isReady = (hasFonts || fontError !== null) && status !== 'loading';

  const tick = useApp((state) => state.tick);
  const updateRules = useApp((state) => state.updateRules);
  const isOnline = useOnline();

  useEffect(() => void open(), [open]);
  // Keeps "now" fresh, also right after the app returns from the background.
  useEffect(() => {
    const timer = setInterval(tick, CLOCK_MS);
    const watcher = AppState.addEventListener('change', (state) => state === 'active' && tick());
    return () => {
      clearInterval(timer);
      watcher.remove();
    };
  }, [tick]);
  useEffect(() => {
    if (status === 'ready' && isOnline) void updateRules();
  }, [status, isOnline, updateRules]);
  const rules = useApp((state) => state.rules);
  const isAiReady = useAiStatus().state === 'ready';
  // The first reading takes minutes, so it starts long before it is needed.
  useEffect(() => {
    if (status === 'ready' && isAiReady) ai.learn(rules);
  }, [status, isAiReady, rules]);
  useEffect(() => {
    if (isReady) void SplashScreen.hideAsync();
  }, [isReady]);

  if (!isReady) return null;
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      {status === 'failed' ? (
        <View style={styles.error}>
          <Sign size={30}>{text.error.title}</Sign>
          <Body>{text.error.note}</Body>
          <Row>
            <Button label={text.error.retry} onPress={() => void open()} />
          </Row>
        </View>
      ) : (
        <Stack
          screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.yellow } }}
        />
      )}
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  error: { flex: 1, justifyContent: 'center', gap: 14, padding: 24, backgroundColor: color.yellow },
});
