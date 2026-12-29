import { bundledRules as RULES } from '@/rules/rules';
import { acceptErrands, acceptExplanation } from '../aiPrompt';
import { readErrands } from '../reader';

const fallback = readErrands('DFA ng 2 PM, tapos parcel', RULES);
const answer = (change: object): string =>
  JSON.stringify({
    errands: [{ kind: 'dfa', title: null, at: '14:00', must: true }],
    has: [],
    dayOffset: null,
    weekday: null,
    departAt: null,
    returnBy: '17:30',
    budget: null,
    ride: null,
    ...change,
  });

describe('acceptErrands', () => {
  it('uses the AI answer and adds what it missed', () => {
    const result = acceptErrands(answer({}), fallback, RULES);
    expect(result.errands.map((e) => [e.kind, e.at])).toEqual([
      ['dfa', 840],
      ['parcel', null],
    ]);
    expect(result.returnBy).toBe(1050);
  });

  it.each([
    ['broken JSON', '{"errands": ['],
    [
      'an invented kind',
      answer({ errands: [{ kind: 'casino', title: null, at: null, must: true }] }),
    ],
    ['no errands', answer({ errands: [] })],
    ['a wrong type', answer({ budget: 'marami' })],
  ])('falls back on %s', (_, text) => {
    expect(acceptErrands(text, fallback, RULES)).toBe(fallback);
  });
});

describe('acceptExplanation', () => {
  const facts = 'Una ang ATM. DFA sa 2:00 PM.';
  it('keeps grounded text and drops hidden thinking', () => {
    expect(acceptExplanation('<think>hmm 99</think>Una ang ATM bago ang DFA ng 2:00.', facts)).toBe(
      'Una ang ATM bago ang DFA ng 2:00.',
    );
  });
  it('rejects made-up numbers', () => {
    expect(acceptExplanation('Aabot ka sa DFA ng 3:45 PM.', facts)).toBeNull();
  });
});
