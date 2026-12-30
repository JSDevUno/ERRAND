import { expect, type Page, test as base } from '@playwright/test';

import { standInAnswer } from '../testing/standInAi';

/** An ordinary Tuesday, 7:00 AM in Manila. */
export const START = new Date('2027-01-05T07:00:00+08:00');

export const test = base.extend<{ problems: string[] }>({
  problems: [
    async ({ page }, use) => {
      const problems: string[] = [];
      page.on('pageerror', (error) => problems.push(`Crash: ${error.message}`));
      page.on('console', (message) => {
        const text = message.text();
        // Map tiles are blocked on purpose, and leaving a page cancels its SQLite worker.
        const isExpected = /Failed to load resource|openfreemap|AJAXError|Worker failed to load/;
        if (message.type() === 'error' && !isExpected.test(text)) {
          problems.push(text);
        }
      });
      await page.exposeFunction('standInAi', standInAnswer);
      await page.clock.install({ time: START });
      await page.route(
        /openfreemap|valhalla|nominatim|photon|githubusercontent|jsdelivr/,
        (route) => route.abort(),
      );
      await use(problems);
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

export const button = (page: Page, name: string | RegExp) =>
  page
    .getByRole('button', { name, exact: typeof name === 'string' })
    .filter({ visible: true })
    .last();
/** Presses like a person: never twice within the double-tap guard. */
export async function press(page: Page, name: string | RegExp): Promise<void> {
  await page.clock.runFor(500);
  await button(page, name).click();
}
export const see = (page: Page, text: string | RegExp) =>
  expect(
    page
      .getByText(text, { exact: typeof text === 'string' })
      .filter({ visible: true })
      .last(),
  ).toBeVisible();

/** Types a sentence and lets the AI, or here its stand-in, read it. */
export async function say(page: Page, sentence: string): Promise<void> {
  await page.getByLabel('Saan ka pupunta?').fill(sentence);
  await press(page, 'Intindihin');
}

/** From the first screen to a plan for the given sentence, leaving from Cubao. */
export async function plan(
  page: Page,
  sentence: string,
  places: Record<string, string> = {},
  stopsAtQuestions = false,
): Promise<void> {
  await page.goto('/');
  await press(page, 'Sabihin');
  await say(page, sentence);
  await press(page, 'Tama, tuloy');
  await see(page, 'Buuin ang lakad');
  if (await button(page, 'Pumili kung saan ka aalis').count()) {
    await press(page, 'Pumili kung saan ka aalis');
    await press(page, 'Cubao, Quezon City');
  }
  for (const [stop, place] of Object.entries(places)) {
    await press(page, `Pumili ng lugar para sa ${stop}`);
    await press(page, place);
  }
  await press(page, 'Ayusin ang ruta');
  await page.waitForURL(/ask|ticket/);
  if (/ask/.test(page.url()) && !stopsAtQuestions) await press(page, 'Ayusin ang ruta');
}

export async function planPassport(page: Page): Promise<void> {
  await plan(
    page,
    'Kukuha ako ng passport, 2 PM sa DFA. Dadaan ako sa parcel, tapos kakain. Kung kaya, mag-grocery.',
    {},
    true,
  );
  await press(page, 'Bagong passport');
  await press(page, 'Wala pa');
  await press(page, 'Ayusin ang ruta');
  await press(page, 'Ayusin');
  await press(page, 'Meron ako nito');
  await see(page, 'Kasya na ang lakad mo.');
  await press(page, 'Balik sa ticket');
  await see(page, 'Ito ang ruta mo');
}

/** Leaves on the trip and waits until it is on screen. */
export async function depart(page: Page): Promise<void> {
  await press(page, 'Lakad na');
  await press(page, /^(Handa na, alis|Alis, kulang)/);
  await see(page, 'Nasa lakad');
}

/** Closes and reopens the app at a page, after giving it a moment to save. */
export async function reopen(page: Page, path = '/'): Promise<void> {
  await page.waitForTimeout(400);
  await page.goto(path);
}

/** Order of the stops on the ticket, top to bottom. */
export async function orderOf(page: Page, names: readonly string[]): Promise<string[]> {
  const found: [number, string][] = [];
  for (const name of names) {
    const box = await page
      .getByText(name, { exact: true })
      .filter({ visible: true })
      .last()
      .boundingBox();
    if (box) found.push([box.y, name]);
  }
  return found.sort((a, b) => a[0] - b[0]).map(([, name]) => name);
}

type Place = [string, string, number, number, number, string, string];
const area = (id: string, name: string, type: string, inside: string, count: number) => [
  id,
  name,
  [],
  type,
  inside,
  14.1,
  120.94,
  count * 10,
  count,
];
const beaches = Array.from({ length: 25 }, (_, i): Place => [
  `Beach ${i + 1}`,
  'dagat',
  14.1,
  120.94,
  0,
  '',
  '',
]);
const LISTS: Record<string, { places: Place[]; near: Place[] }> = {
  r1: {
    places: [
      ['People’s Park', 'parke', 14.13, 121.02, 13655, 'Mo-Su 06:00-18:00', ''],
      ['Sky Ranch', 'saya', 14.095, 120.938, 304, '', '0461234567'],
      ['Taal Vista', 'tanawin', 14.09, 120.93, 0, '', ''],
      ['Maliit na Plaza', 'parke', 14.1, 120.94, 0, '', ''],
      ['Bulalohan', 'kainan', 14.11, 120.95, 0, '', ''],
      ...beaches,
    ],
    near: [],
  },
  r2: { places: [['Talon', 'kalikasan', 14.1, 120.94, 0, '', '']], near: [] },
  r3: { places: [], near: [['Isla', 'isla', 14.2, 120.9, 5, '', '']] },
};

/** Small lists of places, in the shape GitHub publishes them. Returns what was asked for. */
export async function serveLists(page: Page): Promise<string[]> {
  const asked: string[] = [];
  await page.route(/jsdelivr/, async (route) => {
    const name = new URL(route.request().url()).pathname.split('/').pop()!.replace('.json', '');
    asked.push(name);
    const index = {
      updated: '2027-01-02',
      source: 'test',
      areas: [
        area('r1', 'Tagaytay', 'town', 'Cavite', 30),
        area('r2', 'San Jose', 'town', 'Batangas', 1),
        area('r3', 'San Jose', 'town', 'Romblon', 0),
      ],
    };
    await route.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      json: { format: 1, ...(name === 'index' ? index : LISTS[name]) },
    });
  });
  return asked;
}

/** Real places by category, in the shape the map search sends them. Returns what was asked. */
export async function servePlaces(page: Page): Promise<URL[]> {
  const asked: URL[] = [];
  const feature = (id: number, name: string, lat: number, lng: number, city: string) => ({
    geometry: { coordinates: [lng, lat] },
    properties: { osm_type: 'N', osm_id: id, name, street: 'Main Road', city, countrycode: 'PH' },
  });
  await page.route(/photon/, async (route) => {
    const url = new URL(route.request().url());
    asked.push(url);
    const query = url.searchParams.get('q')?.toLowerCase() ?? '';
    const isTagaytay = Number(url.searchParams.get('lat')) < 14.3;
    const cafes = isTagaytay
      ? [feature(1, 'Bag of Beans', 14.11, 120.95, 'Tagaytay')]
      : [
          feature(3, 'Far Coffee', 14.65, 121.06, 'Quezon City'),
          feature(2, 'Near Coffee', 14.62, 121.052, 'Quezon City'),
        ];
    const features = url.searchParams.has('layer')
      ? [feature(9, 'Tagaytay', 14.1, 120.94, 'Cavite')]
      : cafes.filter(({ properties }) => properties.name.toLowerCase().includes(query));
    await route.fulfill({ json: { features } });
  });
  await page.route(/nominatim.*lookup/, (route) =>
    route.fulfill({
      json: [
        {
          display_name: 'Near Coffee',
          lat: '14.62',
          lon: '121.052',
          extratags: { opening_hours: 'Mo-Su 09:00-20:00' },
        },
      ],
    }),
  );
  return asked;
}
