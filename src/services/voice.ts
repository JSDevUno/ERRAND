import * as Speech from 'expo-speech';

export function say(text: string, language: 'fil' | 'en'): void {
  void Speech.stop();
  Speech.speak(text, { language: language === 'fil' ? 'fil-PH' : 'en-PH' });
}

export const stopSaying = (): void => void Speech.stop();
