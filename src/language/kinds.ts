import { DAY_MINUTES, type WeeklyHours } from '@/engine';

export const ITEM_IDS = [
  'valid-id',
  'cash',
  'birth-cert',
  'nbi-clearance',
  'police-clearance',
  'barangay-clearance',
  'cedula',
  'orcr',
  'prescription',
] as const;
export type ItemId = (typeof ITEM_IDS)[number];

export const KIND_IDS = [
  'dfa',
  'psa',
  'nbi',
  'police',
  'barangay',
  'cityhall',
  'lto',
  'sss',
  'philhealth',
  'pagibig',
  'bir',
  'postoffice',
  'bank',
  'atm',
  'bills',
  'remittance',
  'parcel',
  'meal',
  'coffee',
  'grocery',
  'market',
  'pharmacy',
  'hospital',
  'dentist',
  'school',
  'work',
  'church',
  'mall',
  'gas',
  'repair',
  'haircut',
  'laundry',
  'gym',
  'park',
  'sights',
  'hotel',
  'friend',
  'other',
] as const;
export type KindId = (typeof KIND_IDS)[number];

export interface Kind {
  name: { fil: string; en: string };
  /** Usual minutes. A guess until the user finishes this kind of stop. */
  duration: number;
  hours: WeeklyHours;
  isOffice: boolean;
  /** Any nearby branch will do, so no exact place is needed. */
  isNearby: boolean;
  /** Usually costs nothing, so a missing price is not worth a warning. */
  isFree: boolean;
  needs: readonly ItemId[];
  gives: readonly ItemId[];
  /** Words that name this errand, without accents, as regular expressions. */
  words: readonly string[];
}

const hours = (days: readonly number[], open: number, close: number): WeeklyHours =>
  Array.from({ length: 7 }, (_, day) =>
    days.includes(day) ? { open: open * 60, close: close * 60 } : null,
  );
const DAILY = [0, 1, 2, 3, 4, 5, 6];
const WEEKDAYS = [1, 2, 3, 4, 5];
const OFFICE = hours(WEEKDAYS, 8, 17);
const MALL = hours(DAILY, 10, 21);
const ALWAYS: WeeklyHours = Array.from({ length: 7 }, () => ({ open: 0, close: DAY_MINUTES }));

const kind = (
  fil: string,
  en: string,
  duration: number,
  words: readonly string[],
  extra: Partial<Kind> = {},
): Kind => ({
  name: { fil, en },
  duration,
  words,
  hours: MALL,
  isOffice: false,
  isNearby: false,
  isFree: false,
  needs: [],
  gives: [],
  ...extra,
});

const office = { hours: OFFICE, isOffice: true };
const near = { isNearby: true };

/** Hours and durations are common defaults. The app marks them as unchecked. */
export const KINDS: Readonly<Record<KindId, Kind>> = {
  dfa: kind('DFA', 'DFA', 90, ['dfa', 'passport'], {
    ...office,
    needs: ['birth-cert', 'valid-id'],
  }),
  psa: kind(
    'PSA',
    'PSA',
    90,
    ['psa', 'nso', 'birth cert(ificate)?', 'marriage cert(ificate)?', 'cenomar'],
    {
      ...office,
      needs: ['cash', 'valid-id'],
      gives: ['birth-cert'],
    },
  ),
  nbi: kind('NBI', 'NBI', 90, ['nbi( clearance)?'], {
    ...office,
    needs: ['valid-id'],
    gives: ['nbi-clearance'],
  }),
  police: kind('Pulis', 'Police', 60, ['police( clearance| station)?', 'pulis'], {
    ...office,
    needs: ['valid-id'],
    gives: ['police-clearance'],
  }),
  barangay: kind('Barangay', 'Barangay', 30, ['barangay( clearance| hall)?', 'brgy'], {
    ...office,
    needs: ['valid-id'],
    gives: ['barangay-clearance'],
  }),
  cityhall: kind(
    'City Hall',
    'City Hall',
    60,
    ['city ?hall', 'munisipyo', 'cedula', 'business permit'],
    {
      ...office,
      gives: ['cedula'],
    },
  ),
  lto: kind(
    'LTO',
    'LTO',
    120,
    ['lto', 'driver.?s? licen[sc]e', 'lisensya', 'rehistro ng (motor|kotse|sasakyan)'],
    {
      ...office,
      needs: ['valid-id'],
    },
  ),
  sss: kind('SSS', 'SSS', 90, ['sss'], { ...office, needs: ['valid-id'] }),
  philhealth: kind('PhilHealth', 'PhilHealth', 60, ['phil ?health'], {
    ...office,
    needs: ['valid-id'],
  }),
  pagibig: kind('Pag-IBIG', 'Pag-IBIG', 60, ['pag.?ibig', 'hdmf'], {
    ...office,
    needs: ['valid-id'],
  }),
  bir: kind('BIR', 'BIR', 90, ['bir', 'tin (id|number)'], { ...office, needs: ['valid-id'] }),
  postoffice: kind('Post Office', 'Post Office', 30, ['post ?office', 'philpost', 'koreo'], office),
  bank: kind('Bangko', 'Bank', 45, ['bangko', 'bank', 'bdo', 'bpi', 'metrobank', 'landbank'], {
    hours: hours(WEEKDAYS, 9, 15),
    isOffice: true,
    needs: ['valid-id'],
    gives: ['cash'],
  }),
  atm: kind('ATM', 'ATM', 10, ['atm', 'mag.?withdraw', 'withdraw(hin)?', 'maglabas ng pera'], {
    isFree: true,
    ...near,
    hours: ALWAYS,
    gives: ['cash'],
  }),
  bills: kind(
    'Bills',
    'Bills',
    25,
    [
      'bills?',
      'bayad(an)?( ng| sa)? (kuryente|tubig|internet|renta)',
      'magbayad',
      'meralco',
      'maynilad',
      'manila water',
      'pldt',
      'converge',
      'bayad center',
      'kuryente',
    ],
    { ...near, needs: ['cash'] },
  ),
  remittance: kind(
    'Padala',
    'Remittance',
    20,
    [
      'remit(tance)?',
      'palawan( express)?',
      'cebuana',
      'western union',
      'mlhuillier',
      'magpadala ng pera',
    ],
    {
      ...near,
      needs: ['valid-id'],
    },
  ),
  parcel: kind(
    'Parcel',
    'Parcel',
    15,
    ['parcel', 'package', 'lbc', 'j ?& ?t', 'jnt', 'padala', 'pick ?up ng order'],
    { ...near, isFree: true },
  ),
  meal: kind(
    'Kain',
    'Meal',
    60,
    [
      '(ka)?kain(in|an)?',
      'kumain',
      'mag.?(lunch|dinner|breakfast|almusal|tanghalian|hapunan)',
      'lunch',
      'dinner',
      'breakfast',
      'almusal',
      'tanghalian',
      'hapunan',
      'eat',
      'jollibee',
      'mcdo',
      'restaurant',
      'samgyup',
    ],
    { ...near, hours: hours(DAILY, 6, 22) },
  ),
  coffee: kind('Kape', 'Coffee', 45, ['kape', 'mag.?kape', 'coffee', 'starbucks', 'milk ?tea'], {
    ...near,
    hours: hours(DAILY, 7, 22),
  }),
  grocery: kind(
    'Grocery',
    'Grocery',
    60,
    ['(mag.?)?grocery', 'supermarket', 'puregold', 'savemore'],
    {
      ...near,
      hours: hours(DAILY, 9, 21),
    },
  ),
  market: kind(
    'Palengke',
    'Market',
    45,
    ['palengke', 'mamalengke', 'wet market', 'market', 'divisoria'],
    {
      ...near,
      hours: hours(DAILY, 5, 18),
      needs: ['cash'],
    },
  ),
  pharmacy: kind(
    'Botika',
    'Pharmacy',
    15,
    ['botika', 'pharmacy', 'mercury( drug)?', 'watsons', '(bibili|bili) ng gamot', 'gamot'],
    {
      ...near,
      hours: hours(DAILY, 7, 22),
    },
  ),
  hospital: kind(
    'Ospital',
    'Hospital',
    120,
    ['ospital', 'hospital', 'clinic', 'doctor', 'doktor', 'check.?up', 'laboratory'],
    {
      hours: ALWAYS,
    },
  ),
  dentist: kind('Dentista', 'Dentist', 60, ['dentista?', 'magpabunot', 'pasta ng ngipin'], {
    hours: hours([1, 2, 3, 4, 5, 6], 9, 18),
  }),
  school: kind(
    'Eskwela',
    'School',
    30,
    [
      'eskwela(han)?',
      'school',
      'paaralan',
      '(sundo|susunduin|sunduin|hatid|ihatid)( ang| si| sina)? (anak|bata|mga bata|kids)',
    ],
    { isFree: true, hours: hours([1, 2, 3, 4, 5, 6], 6, 19) },
  ),
  work: kind(
    'Trabaho',
    'Work',
    120,
    ['trabaho', 'office', 'opisina', 'meeting', 'interview', 'client'],
    { isFree: true, hours: hours(DAILY, 6, 22) },
  ),
  church: kind(
    'Simbahan',
    'Church',
    60,
    ['simbahan', 'magsimba', 'simba', 'church', 'misa', 'mass', 'mosque', 'masjid'],
    { isFree: true, hours: hours(DAILY, 5, 21) },
  ),
  mall: kind('Mall', 'Mall', 90, [
    'mall',
    'sm( [a-z]+)?',
    'robinsons?',
    'ayala malls?',
    'trinoma',
    'megamall',
    'mag.?shopping',
  ]),
  gas: kind('Gasolina', 'Gas', 10, ['gasolina(han)?', 'mag.?pa.?gas', 'gas station', 'pa.?gas'], {
    ...near,
    hours: ALWAYS,
  }),
  repair: kind(
    'Pagawa',
    'Repair',
    60,
    ['pagawa', 'magpagawa', 'ipapagawa', 'repair', 'talyer', 'vulcanizing', 'change oil'],
    {
      hours: hours([1, 2, 3, 4, 5, 6], 8, 18),
    },
  ),
  haircut: kind(
    'Gupit',
    'Haircut',
    40,
    ['gupit', 'magpagupit', 'haircut', 'salon', 'barbero', 'parlor'],
    { ...near, hours: hours(DAILY, 9, 20) },
  ),
  laundry: kind('Laba', 'Laundry', 15, ['laundry', 'labahan', 'magpalaba', 'labada'], {
    ...near,
    hours: hours(DAILY, 7, 20),
  }),
  gym: kind('Gym', 'Gym', 75, ['gym', 'mag.?gym', 'work ?out'], { hours: hours(DAILY, 6, 22) }),
  park: kind('Parke', 'Park', 60, ['parke', 'park', 'burnham( park)?', 'luneta', 'rizal park'], {
    isFree: true,
    hours: hours(DAILY, 5, 20),
  }),
  sights: kind(
    'Pasyal',
    'Sights',
    60,
    [
      'museum',
      'museo',
      'mines view',
      'strawberry farm',
      'intramuros',
      'beach',
      'zoo',
      'view ?deck',
      'botanical garden',
    ],
    {
      hours: hours(DAILY, 8, 17),
    },
  ),
  hotel: kind('Hotel', 'Hotel', 20, ['hotel', 'airbnb', 'check.?in', 'transient'], {
    hours: ALWAYS,
  }),
  friend: kind(
    'Kaibigan',
    'Friend',
    60,
    ['(kaibigan|tropa|friend|barkada)', '(kay|kina|bahay ni) [a-z]+'],
    { isFree: true, hours: hours(DAILY, 7, 22) },
  ),
  other: kind('Hinto', 'Stop', 30, [], { hours: ALWAYS }),
};

/** Where to get something you do not have yet. */
export const PROVIDERS: Readonly<Partial<Record<ItemId, KindId>>> = {
  cash: 'atm',
  'birth-cert': 'psa',
  'nbi-clearance': 'nbi',
  'police-clearance': 'police',
  'barangay-clearance': 'barangay',
  cedula: 'cityhall',
};

export const ITEM_WORDS: Readonly<Record<ItemId, string>> = {
  'valid-id': '(valid )?id',
  cash: 'cash|pera',
  'birth-cert': 'birth cert(ificate)?|psa birth cert(ificate)?',
  'nbi-clearance': 'nbi clearance',
  'police-clearance': 'police clearance',
  'barangay-clearance': '(barangay|brgy) clearance',
  cedula: 'cedula',
  orcr: 'or ?/? ?cr',
  prescription: 'reseta|prescription',
};
