import { readDetails } from '../reader';

const h = (hour: number, minute = 0): number => hour * 60 + minute;

describe('exact details', () => {
  it.each([
    ['Alis ng 8, uwi bago 5:30', { departAt: h(8), returnBy: h(17, 30) }],
    ['Aalis ako ng 7:15 AM', { departAt: h(7, 15) }],
    ['Dapat makauwi ng 6 PM', { returnBy: h(18) }],
    ['Budget ko 1,500', { budget: 1500 }],
    ['₱800 lang ang budget', { budget: 800 }],
    ['500 pesos', { budget: 500 }],
    ['Bukas, DFA', { dayOffset: 1 }],
    ['Makalawa ng umaga', { dayOffset: 2 }],
    ['Mamaya sa mall', { dayOffset: 0 }],
    ['Sa Sabado, Baguio', { weekday: 6 }],
    ['Explore Tagaytay on Saturday', { weekday: 6 }],
  ])('reads: %s', (sentence, expected) => expect(readDetails(sentence)).toMatchObject(expected));

  it.each([
    ['DFA ng 2pm', [h(14)]],
    ['dentist ng alas tres ng hapon', [h(15)]],
    ['sundo ng 4:30', [h(16, 30)]],
    ['Meeting ng 10, lunch ng 12', [h(10), h(12)]],
    ['Interview ng alas nuwebe ng umaga', [h(9)]],
    ['Check-in ng 14:00', [h(14)]],
    ['Palengke ng 6 ng umaga', [h(6)]],
    ['Bibili ng 2 kilong bigas', []],
    ['Kain ng 2 sa mall', [h(14)]],
    ['Bangko', []],
    ['25 PM', []],
  ])('finds the times in: %s', (sentence, expected) =>
    expect(readDetails(sentence).times.map(({ at }) => at)).toEqual(expected),
  );

  it.each([
    ['Botika. Kung kaya, mag-grocery. Bangko.', 'mag-grocery', ['Botika', 'Bangko']],
    ['Mag-grocery, kung kaya', 'mag-grocery', []],
    ['Gym, kunin ang laundry kung may oras', 'laundry', ['gym']],
    ['Kung kaya gym, tapos botika', 'gym', ['botika']],
  ])('knows which part is only if possible: %s', (sentence, optional, required) => {
    const { optionalAt } = readDetails(sentence);
    const isOptional = (word: string) => {
      const at = sentence.toLowerCase().indexOf(word.toLowerCase());
      return optionalAt.some(({ from, to }) => at >= from && at < to);
    };
    expect(isOptional(optional)).toBe(true);
    expect(required.map(isOptional)).toEqual(required.map(() => false));
  });

  it('never crashes on strange input', () => {
    for (const text of ['((((', '99:99 PM', '₱', '😀😀', 'a'.repeat(5000), 'kung kaya', '']) {
      expect(() => readDetails(text)).not.toThrow();
    }
  });
});
