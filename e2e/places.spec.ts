import { button, expect, press, see, serveLists, servePlaces, test } from './helpers';

const NAME = 'Pangalan ng Kape';

test('lists real cafés near the start, then finds one by name', async ({ page }) => {
  const asked = await servePlaces(page);
  await page.goto('/');
  await press(page, 'Buuin');
  await press(page, 'Pumili kung saan ka aalis');
  await press(page, 'Cubao, Quezon City');
  await press(page, 'Magdagdag');
  await press(page, 'Kape');
  await see(page, 'Malapit sa: Cubao, Quezon City');
  await see(page, '2 nahanap, una ang pinakamalapit. Paghahanap mula sa OpenStreetMap');
  expect(asked[0]!.searchParams.getAll('osm_tag')).toEqual(['amenity:cafe']);
  const top = async (name: string) => (await page.getByText(name).last().boundingBox())!.y;
  expect(await top('Near Coffee')).toBeLessThan(await top('Far Coffee'));
  await page.screenshot({ path: 'test-results/kind-near.png' });

  await page.getByLabel(NAME).fill('zzz');
  await press(page, 'Hanapin');
  await see(page, 'Walang nahanap. Subukan ang ibang salita.');
  await page.getByLabel(NAME).fill('near');
  await press(page, 'Hanapin');
  await see(page, /^1 nahanap/);
  await press(page, /^Near Coffee/);
  await see(page, 'Isang hinto');
  await see(page, 'Near Coffee, Main Road, Quezon City');
  await see(page, '9:00 AM');
  await see(page, 'Oras mula sa OpenStreetMap. Tingnan muna kung tama pa.');
  await press(page, 'Ilagay sa lakad');
  await press(page, 'Ayusin ang ruta');
  await see(page, 'Ito ang ruta mo');
});

test('looks in the town the user types, not where they are', async ({ page }) => {
  await servePlaces(page);
  await page.goto('/');
  await press(page, 'Buuin');
  await press(page, 'Magdagdag');
  await press(page, 'Kape');
  // No start yet, so it asks for a town first.
  await expect(button(page, 'Hanapin')).toBeDisabled();
  await page.getByLabel('Saang bayan o lungsod?').fill('Tagaytay');
  await press(page, 'Dito');
  await see(page, 'Malapit sa: Tagaytay, Cavite');
  await see(page, 'Bag of Beans');
  await expect(page.getByText('Near Coffee')).toHaveCount(0);
  await press(page, 'Kahit saan malapit');
  await see(page, 'Isang hinto');
});

test('says so when the search has no internet, and still lets the user go on', async ({ page }) => {
  await page.goto('/');
  await press(page, 'Buuin');
  await press(page, 'Pumili kung saan ka aalis');
  await press(page, 'Cubao, Quezon City');
  await press(page, 'Magdagdag');
  await press(page, 'Botika');
  await see(page, 'Hindi makahanap ngayon. Tingnan ang internet.');
  await press(page, 'Kahit saan malapit');
  await press(page, 'Ilagay sa lakad');
  await see(page, 'Buuin ang lakad');
});

test('searches by name inside the explored town', async ({ page }) => {
  await serveLists(page);
  await page.goto('/explore/new?q=Tagaytay');
  const filter = page.getByLabel('Hanapin ang pangalan sa Tagaytay');
  await filter.fill('bulalo');
  await see(page, 'Bulalohan');
  await expect(page.getByText('Taal Vista')).toHaveCount(0);
  await press(page, 'Kainan');
  await see(page, 'Bulalohan');
  await filter.fill('taal');
  await see(page, 'Walang “taal” sa listahang ito.');
  await expect(button(page, 'Hanapin sa Google Maps: taal, Tagaytay')).toBeVisible();
  await page.screenshot({ path: 'test-results/explore-filter.png' });
  await filter.fill('');
  await press(page, 'Kainan');
  await see(page, 'Taal Vista');
});
