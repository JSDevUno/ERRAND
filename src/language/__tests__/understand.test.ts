import { bundledRules as RULES } from '@/rules/rules';
import { readSentence } from '@testing/readSentence';
import { type Understood, writeAnswer } from '@testing/writeAnswer';
import { addPrerequisites } from '../errands';
import { parseAnswer, toErrands, understandPrompt } from '../understand';

const NOTHING: Understood = {
  errands: [],
  explore: { place: '', likes: [] },
  has: [],
  ride: null,
};
const stop = (words: string, kind: string, name = '') => ({ words, kind, name });
const read = (sentence: string, change: Partial<Understood>) =>
  toErrands(parseAnswer(writeAnswer({ ...NOTHING, ...change }))!, sentence, RULES);

describe('what the AI is told', () => {
  it('gets every choice from the rules', () => {
    const prompt = understandPrompt(RULES);
    for (const kind of RULES.kinds) {
      expect(prompt).toContain(kind.name.en);
      expect(prompt).toContain(`${kind.id} (`);
    }
    for (const { name } of RULES.explore.interests) expect(prompt).toContain(`${name.en} (`);
  });

  it('is shown only examples it could give itself', () => {
    for (const { text, answer } of RULES.examples) {
      const lines = parseAnswer(answer)!;
      expect(lines).toHaveLength(answer.split('\n').length);
      const { errands, explore, has, ride } = toErrands(lines, text, RULES);
      const places = lines.filter(({ kind }) => kind === 'explore');
      expect(explore?.interests ?? []).toHaveLength(places[0]?.more.length ?? 0);
      expect(errands.length + places.length + has.length + Number(ride !== null)).toBe(
        lines.length,
      );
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

  it('ignores a ride or a paper nobody mentioned', () => {
    const lines = parseAnswer('pharmacy: Botika\nhas: pera = Cash\nride: motor = motor')!;
    const { ride, has, errands } = toErrands(lines, 'Botika lang', RULES);
    expect({ ride, has, count: errands.length }).toEqual({ ride: null, has: [], count: 1 });
  });

  it('makes sense of a word that is not one of the choices', () => {
    const lines = parseAnswer(
      'salon: mag-rebond\nbotika: gamot\nexplore: Batanes = Lighthouses, Surfing, Beach',
    )!;
    const { errands, explore } = toErrands(lines, 'Mag-rebond, gamot, tapos Batanes', RULES);
    expect(errands.map(({ kind, title }) => [kind, title])).toEqual([
      ['other', 'Mag-rebond'],
      ['pharmacy', null],
    ]);
    expect(explore?.interests).toEqual(['dagat', 'kasaysayan']);
  });

  it('trusts the name of a category more than a guess', () => {
    const kinds = (answer: string, sentence: string) =>
      toErrands(parseAnswer(answer)!, sentence, RULES).errands.map(({ kind }) => kind);
    expect(kinds('grocery: sa palengke', 'Bigas sa palengke')).toEqual(['market']);
    expect(kinds('philhealth: Pag-IBIG', 'Update ko Pag-IBIG ko')).toEqual(['pagibig']);
    expect(kinds('grocery: school supplies', 'Bili ng school supplies')).toEqual(['grocery']);
    expect(kinds('laundry: Laba', 'Pick up laundry')).toEqual(['laundry']);
    expect(kinds('laundry: Laba', 'Pick up my phone')).toEqual([]);
    expect(kinds('meal: labas\nnothing: uwi', 'Kain sa labas, uwi')).toEqual(['meal']);
  });

  it('takes one area to explore, and makes exact spots stops', () => {
    const lines = parseAnswer('explore: Baguio\nexplore: Mines View\nexplore: 5 PM')!;
    const { errands, explore } = toErrands(lines, 'Baguio: Mines View, 5 PM uwi', RULES);
    expect(explore?.place).toBe('Baguio');
    expect(errands.map(({ title }) => title)).toEqual(['Mines View']);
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
      has: [{ words: 'may dala', item: item!.name.en }],
      ride: { words: 'may dala na ako', name: 'car' },
    });
    expect(result.explore).toEqual({ place: 'Vigan', interests: [first!.id] });
    expect(result.has).toEqual([item!.id]);
    expect(result.ride).toBe('car');
  });

  it('refuses an answer in another shape', () => {
    for (const bad of ['', 'Sorry', '{}', '{"about":"errands"}'])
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
