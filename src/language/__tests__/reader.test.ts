import { bundledRules as RULES } from '@/rules/rules';
import { addPrerequisites } from '../errands';
import { readErrands } from '../reader';

const h = (hour: number, minute = 0): number => hour * 60 + minute;

/** [sentence, errands as kind, kind@minute, or kind? when optional] */
const SENTENCES: readonly [string, readonly string[]][] = [
  [
    'Kukuha ako ng passport, 2 PM ang appointment ko sa DFA. Dadaan din ako sa parcel, tapos kakain. Kung kaya, mag-grocery.',
    [`dfa@${h(14)}`, 'parcel', 'meal', 'grocery?'],
  ],
  ['Pupunta ako sa DFA ng 2pm', [`dfa@${h(14)}`]],
  ['Kailangan ko ng NBI clearance at police clearance', ['nbi', 'police']],
  ['Magbabayad ako ng Meralco tapos mag-grocery', ['bills', 'grocery']],
  ['Bibili ng gamot sa Mercury Drug', ['pharmacy']],
  ['May dentist ako ng alas tres ng hapon', [`dentist@${h(15)}`]],
  ['Susunduin ang anak ng 4:30', [`school@${h(16, 30)}`]],
  ['Magsisimba ako tapos kakain sa Jollibee', ['church', 'meal']],
  ['Magsimba, tapos kumain', ['church', 'meal']],
  ['Withdraw muna, tapos palengke', ['atm', 'market']],
  ['Go to the bank then pick up a parcel', ['bank', 'parcel']],
  ['Check-up sa ospital ng 9 AM', [`hospital@${h(9)}`]],
  ['Magpapagupit ako at magkakape', ['haircut', 'coffee']],
  ['Magpagupit, magkape', ['haircut', 'coffee']],
  ['Pupunta sa SM Megamall para mag-shopping', ['mall']],
  ['Dadaan sa kaibigan', ['friend']],
  ['Dadaan kay Ana', ['friend']],
  ['Pupunta ako sa Quiapo', ['other']],
  ['Pa-gas muna tapos trabaho', ['gas', 'work']],
  ['SSS, PhilHealth, Pag-IBIG', ['sss', 'philhealth', 'pagibig']],
  ['Kukuha ng birth certificate', ['psa']],
  ['Mag-renew ng lisensya sa LTO', ['lto']],
  ['Meeting ng 10, lunch ng 12', [`work@${h(10)}`, `meal@${h(12)}`]],
  ['Interview ng alas nuwebe ng umaga', [`work@${h(9)}`]],
  ['Gym ng 6 AM tapos almusal', [`gym@${h(6)}`, 'meal']],
  ['Baguio trip: Burnham Park, Mines View, tapos strawberry farm', ['park', 'sights']],
  ['Magpapadala ng pera sa Palawan Express', ['remittance']],
  ['Kunin ang laundry kung may oras', ['laundry?']],
  ['Mag-grocery, kung kaya', ['grocery?']],
  ['Bayad ng kuryente at tubig', ['bills']],
  ['Kukuha ng barangay clearance bago pumunta sa NBI', ['barangay', 'nbi']],
  ['City hall para sa business permit', ['cityhall']],
  ['BIR para sa TIN number', ['bir']],
  ['Ipapagawa ang motor sa talyer', ['repair']],
  ['Bangko ng 9:15', [`bank@${h(9, 15)}`]],
  ['Philpost, kukuha ng package', ['postoffice', 'parcel']],
  ['Mamalengke ng 6 ng umaga', [`market@${h(6)}`]],
  ['Dinner ng 7 ng gabi', [`meal@${h(19)}`]],
  ['LBC pickup and coffee', ['parcel', 'coffee']],
  ['Dadalhin ang bata sa school ng 7 AM, tapos office', [`school@${h(7)}`, 'work']],
  ['Visit the museum', ['sights']],
  ['Check-in sa hotel ng 14:00', [`hotel@${h(14)}`]],
  ['Bibili ng ulam sa palengke tapos botika', ['market', 'pharmacy']],
  ['Bayad bills, bangko, uwi', ['bills', 'bank']],
  ['Kakain kami sa labas', ['meal']],
  ['PSA muna bago DFA', ['psa', 'dfa']],
  ['Pick up order from J&T', ['parcel']],
  ['Mag-withdraw at magbayad ng renta', ['atm', 'bills']],
  ['Magpalaba, magpa-gas', ['laundry', 'gas']],
  ['Magpapagawa ng kotse, magpapalaba', ['repair', 'laundry']],
  ['asdf qwerty', []],
  ['', []],
];

describe('readErrands', () => {
  it.each(SENTENCES)('reads: %s', (sentence, expected) => {
    const found = readErrands(sentence, RULES).errands.map(
      ({ kind, at, must }) => kind + (at === null ? '' : `@${at}`) + (must ? '' : '?'),
    );
    expect(found).toEqual(expected);
  });

  it.each([
    ['Alis ng 8, uwi bago 5:30', { departAt: h(8), returnBy: h(17, 30) }],
    ['Aalis ako ng 7:15 AM', { departAt: h(7, 15) }],
    ['Dapat makauwi ng 6 PM', { returnBy: h(18) }],
    ['Budget ko 1,500', { budget: 1500 }],
    ['₱800 lang ang budget', { budget: 800 }],
    ['500 pesos', { budget: 500 }],
    ['Bukas, DFA', { dayOffset: 1 }],
    ['Sa Sabado, Baguio', { weekday: 6 }],
    ['Commute lang ako', { ride: 'commute' }],
    ['Naka-motor ako', { ride: 'motor' }],
    ['Magda-drive ako', { ride: 'car' }],
  ])('understands: %s', (sentence, expected) => {
    expect(readErrands(sentence, RULES)).toMatchObject(expected);
  });

  it('knows what is already in hand', () => {
    const result = readErrands('May birth certificate na ako. DFA ng 1 PM.', RULES);
    expect(result.has).toEqual(['birth-cert']);
    expect(result.errands.map((errand) => errand.kind)).toEqual(['dfa']);
  });

  it('keeps the name of a place it does not know', () => {
    expect(readErrands('Pupunta ako sa Quiapo', RULES).errands[0]?.title).toBe('Quiapo');
  });

  it('never crashes on strange input', () => {
    for (const text of ['((((', '99:99 PM', '₱', '😀😀', 'a'.repeat(5000), '25 PM bank 1,2,3']) {
      expect(() => readErrands(text, RULES)).not.toThrow();
    }
  });
});

describe('addPrerequisites', () => {
  const kinds = (sentence: string, held: string[] = []): string[] =>
    addPrerequisites(readErrands(sentence, RULES).errands, held, RULES).map(
      (errand) => errand.kind,
    );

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

describe('looking around', () => {
  const area = (sentence: string) => {
    const { explore, errands } = readErrands(sentence, RULES);
    return [explore?.place ?? null, explore?.interests ?? [], errands.map(({ kind }) => kind)];
  };

  it.each([
    ['Gala sa Tagaytay', ['Tagaytay', [], []]],
    ['Gala sa Tagaytay sa Sabado', ['Tagaytay', [], []]],
    ['Gala tayo bukas sa Tagaytay', ['Tagaytay', [], []]],
    ['Explore Tagaytay on Saturday', ['Tagaytay', [], []]],
    ['places to visit in Puerto Princesa', ['Puerto Princesa', [], []]],
    ['Gala sa Batangas, beach at kainan', ['Batangas', ['dagat', 'kainan'], []]],
    ['gala sa batangas beach at kainan', ['Batangas', ['dagat', 'kainan'], []]],
    ['Mamasyal sa San Jose, gusto ko ng falls', ['San Jose', ['kalikasan'], []]],
    ['Bakasyon sa Boracay tapos dentist', ['Boracay', [], ['dentist']]],
    ['Gala sa Palawan', ['Palawan', [], []]],
    ['Gala sa Intramuros', ['Intramuros', [], []]],
    ['Gala sa mall', [null, [], ['mall']]],
    ['Kain sa Jollibee', [null, [], ['meal']]],
    ['Gala bukas', [null, [], []]],
  ])('reads "%s"', (sentence, expected) => expect(area(sentence)).toEqual(expected));

  it('keeps the day and a meal with a time', () => {
    const { explore, errands, weekday } = readErrands(
      'Gala sa Vigan sa Linggo, kain ng 12 PM',
      RULES,
    );
    expect(explore).toEqual({ place: 'Vigan', interests: [] });
    expect(weekday).toBe(0);
    expect(errands).toMatchObject([{ kind: 'meal', at: 720 }]);
  });
});
