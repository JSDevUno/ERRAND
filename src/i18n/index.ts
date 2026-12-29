import { en } from './en';
import { fil } from './fil';

export type Text = typeof fil;
export type Language = 'fil' | 'en';

const texts: Record<Language, Text> = { fil, en };
export const textFor = (language: Language): Text => texts[language];
