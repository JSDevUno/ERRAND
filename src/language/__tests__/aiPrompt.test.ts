import { bundledRules as RULES } from '@/rules/rules';
import { acceptErrands } from '../aiPrompt';
import { readErrands } from '../reader';

const TEXT = 'DFA ng 2 PM, tapos ihatid ang aso sa vet, tapos parcel';
const known = readErrands(TEXT, RULES);
const accept = (errands: unknown, text = TEXT) =>
  acceptErrands(JSON.stringify({ errands }), text, readErrands(text, RULES), RULES);

describe('acceptErrands', () => {
  it('adds a stop the rules missed, in the words of the user', () => {
    const result = accept([
      { words: 'DFA ng 2 PM', kind: 'dfa' },
      { words: 'ihatid ang aso sa vet', kind: 'other' },
    ]);
    expect(result.errands).toEqual([
      ...known.errands,
      { kind: 'other', title: 'Ihatid ang aso sa vet', at: null, must: true, service: null },
    ]);
  });

  it.each([
    ['words the user never said', [{ words: 'kumuha ng lisensya', kind: 'lto' }]],
    ['a second meaning for words already read', [{ words: 'DFA ng 2 PM', kind: 'lto' }]],
    ['a kind that is already there', [{ words: 'ihatid ang aso sa vet', kind: 'parcel' }]],
    ['an invented kind', [{ words: 'ihatid ang aso sa vet', kind: 'casino' }]],
    ['part of a word', [{ words: 'atid ang aso', kind: 'other' }]],
    ['no errands', []],
    ['a wrong shape', 'marami'],
  ])('ignores %s', (_, errands) => {
    expect(accept(errands)).toEqual(known);
  });

  it.each([
    ['Bukas, botika', 'Bukas'],
    ['Botika tapos ligo sa bahay', 'ligo sa bahay'],
  ])('does not take a day or going home as a stop: %s', (text, words) => {
    expect(accept([{ words, kind: 'other' }], text)).toEqual(readErrands(text, RULES));
  });

  it('ignores broken JSON', () => {
    expect(acceptErrands('{"errands": [', TEXT, known, RULES)).toBe(known);
  });

  it('never changes times, budget, or what the user has', () => {
    const answer = JSON.stringify({ errands: [], has: ['valid-id'], budget: 5, departAt: '01:00' });
    expect(acceptErrands(answer, TEXT, known, RULES)).toEqual(known);
  });
});
