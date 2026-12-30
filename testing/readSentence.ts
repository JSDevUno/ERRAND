import type { Errands } from '@/language/errands';
import { parseAnswer, toErrands } from '@/language/understand';
import type { BaseRules } from '@/rules/schema';
import { standInAnswer } from './standInAi';

/** What the app does with a sentence, with the stand-in answering for the AI. */
export function readSentence(sentence: string, rules: BaseRules): Errands {
  const answer = parseAnswer(standInAnswer(sentence));
  if (!answer) throw new Error('The stand-in gave a bad answer');
  return toErrands(answer, sentence, rules);
}
