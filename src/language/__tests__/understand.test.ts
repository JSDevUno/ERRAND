import { bundledRules as RULES } from '@/rules/rules';
import { readSentence } from '@testing/readSentence';
import { addPrerequisites } from '../errands';
import {
  answerGrammar,
  parseAnswer,
  toErrands,
  understandPrompt,
  writeAnswer,
} from '../understand';

const NOTHING = { errands: [], explore: { place: '', likes: [] }, has: [], ride: '' };
const stop = (words: string, kind: string, name = '') => ({ words, kind, name });
const read = (sentence: string, change: object) =>
  toErrands({ ...NOTHING, ...change }, sentence, RULES);

describe('what the AI is told', () => {
  it('gets every choice from the rules', () => {
    const prompt = understandPrompt(RULES);
    const grammar = answerGrammar(RULES);
    for (const kind of RULES.kinds) {
      expect(prompt).toContain(kind.name.en);
      expect(grammar).toContain(JSON.stringify(kind.id));
    }
    for (const { name } of RULES.explore.interests) expect(grammar).toContain(name.en);
  });

  it('is shown only examples it could give itself', () => {
    for (const { text, answer } of RULES.examples) {
      const parsed = parseAnswer(writeAnswer(answer));
      expect(parsed).not.toBeNull();
      const { errands, explore, has } = toErrands(parsed!, text, RULES);
      expect(errands).toHaveLength(parsed!.errands.length);
      expect(explore?.interests ?? []).toHaveLength(parsed!.explore.likes.length);
      expect(has).toHaveLength(parsed!.has.length);
    }
  });
});

describe('what the AI answers', () => {
  it('gives each time to the errand it was said with', () => {
    const { errands } = read('DFA ng 2 PM, tapos kain ng 5 PM, tapos botika', {
      errands: [stop('DFA', 'dfa'), stop('kain', 'meal'), stop('botika', 'pharmacy')],
    });
    expect(errands.map(({ at }) => at)).toEqual([840, 1020, null]);
  });

  it('leaves a time unused when its errand was not understood', () => {
    const { errands } = read('Meeting ng 10, lunch ng 12', { errands: [stop('lunch', 'meal')] });
    expect(errands.map(({ at }) => at)).toEqual([720]);
  });

  it('marks what is only if possible', () => {
    const { errands } = read('Botika. Kung kaya, mag-grocery.', {
      errands: [stop('Botika', 'pharmacy'), stop('mag-grocery', 'grocery')],
    });
    expect(errands.map(({ must }) => must)).toEqual([true, false]);
  });

  it('drops what the user never said', () => {
    const { errands, explore } = read('Botika lang', {
      errands: [stop('Botika', 'pharmacy'), stop('sinehan', 'mall'), stop('', 'bank')],
      explore: { place: 'Boracay', likes: ['Beaches'] },
    });
    expect(errands.map(({ kind }) => kind)).toEqual(['pharmacy']);
    expect(explore).toBeNull();
  });

  it('keeps names, meals, and unknown places readable', () => {
    const { errands } = read('SM Megamall, almusal, tapos pa-notaryo', {
      errands: [
        stop('SM Megamall', 'mall', 'SM Megamall'),
        stop('almusal', 'meal', 'Almusal'),
        stop('pa-notaryo', 'other'),
      ],
    });
    expect(errands.map(({ title }) => title)).toEqual(['SM Megamall', 'Almusal', 'Pa-notaryo']);
  });

  it('joins one errand that was listed twice, but not two places', () => {
    const { errands } = read('Bayad ng kuryente at tubig. Kay Ana at kay Ben.', {
      errands: [
        stop('kuryente', 'bills'),
        stop('tubig', 'bills'),
        stop('kay Ana', 'friend', 'Ana'),
        stop('kay Ben', 'friend', 'Ben'),
      ],
    });
    expect(errands.map(({ title }) => title)).toEqual([null, 'Ana', 'Ben']);
  });

  it('turns likes, papers, and the ride into choices the app knows', () => {
    const [first] = RULES.explore.interests;
    const [item] = RULES.items;
    const result = read('Gala sa Vigan, may dala na ako', {
      explore: { place: 'Vigan', likes: [first!.name.en] },
      has: [item!.name.en],
      ride: 'car',
    });
    expect(result.explore).toEqual({ place: 'Vigan', interests: [first!.id] });
    expect(result.has).toEqual([item!.id]);
    expect(result.ride).toBe('car');
  });

  it('refuses an answer in another shape', () => {
    for (const bad of ['', 'Sorry', '{}', '{"about":"errands"}', 'pharmacy: botika'])
      expect(parseAnswer(bad)).toBeNull();
  });
});

describe('addPrerequisites', () => {
  const kinds = (sentence: string, held: string[] = []): string[] =>
    addPrerequisites(readSentence(sentence, RULES).errands, held, RULES).map(({ kind }) => kind);

  it('adds the PSA and an ATM for a passport', () => {
    expect(kinds('Passport')).toEqual(['dfa', 'psa', 'atm']);
  });

  it('adds nothing that is already held', () => {
    expect(kinds('Passport', ['birth-cert'])).toEqual(['dfa']);
    expect(kinds('Passport', ['cash'])).toEqual(['dfa', 'psa']);
  });

  it('does not add an ATM when the bank is already a stop', () => {
    expect(kinds('Bangko tapos PSA')).toEqual(['bank', 'psa']);
  });
});
