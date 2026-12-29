import { button, expect, press, reopen, see, serveLists, test } from './helpers';

test('says a place, picks what to visit, and gets a route', async ({ page }) => {
  await serveLists(page);
  await page.goto('/');
  await press(page, 'Sabihin');
  await page.getByLabel('Saan ka pupunta?').fill('Gala sa Tagaytay');
  await see(page, 'Gala sa Tagaytay');
  await press(page, 'Tama, tuloy');
  await see(page, /^Cavite\. Mula sa OpenStreetMap, Sabado, 2 Enero/);

  // Well-known and usual sights come first. The rest waits for the user's choice.
  await see(page, 'Sky Ranch');
  await expect(page.getByText('Maliit na Plaza', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Bulalohan', { exact: true })).toHaveCount(0);
  await press(page, 'Kainan');
  await see(page, 'Bulalohan');
  await expect(page.getByText('Sky Ranch', { exact: true })).toHaveCount(0);
  await press(page, 'Isama');
  await press(page, 'Kainan');
  await page.getByRole('button', { name: 'Isama', exact: true }).first().click();
  await page.screenshot({ path: 'test-results/explore.png' });
  await press(page, 'Idagdag ang 2 lugar');

  await see(page, 'Buuin ang lakad');
  await see(page, 'Bulalohan');
  await see(page, 'People’s Park');
  await press(page, 'Pumili kung saan ka aalis');
  await press(page, 'Cubao, Quezon City');
  await press(page, 'Ayusin ang ruta');
  await page.waitForURL(/ticket/);
  await see(page, 'Ito ang ruta mo');
});

test('asks which place when several share a name', async ({ page }) => {
  await serveLists(page);
  await page.goto('/');
  await press(page, /^Gumala/);
  await page.getByLabel('Saan mo gustong gumala?').fill('san jose');
  await press(page, 'Hanapin');
  await see(page, '2 lugar ang may ganitong pangalan. Alin dito?');
  await press(page, /Batangas/);
  await see(page, 'Talon');
  await see(page, '1 lang ang nakalista rito. Baka mas marami sa Google Maps.');
  await see(page, 'Hanapin sa Google Maps: San Jose');
});

test('shows places nearby when a small town has none', async ({ page }) => {
  await serveLists(page);
  await page.goto('/explore/new?q=San%20Jose');
  await press(page, /Romblon/);
  await see(page, 'Walang nakalista rito. Subukan ang Google Maps.');
  await see(page, 'Malapit sa San Jose');
  await see(page, 'Isla');
});

test('helps with a misspelled or unknown name', async ({ page }) => {
  await serveLists(page);
  await page.goto('/');
  await press(page, 'Sabihin');
  await page.getByLabel('Saan ka pupunta?').fill('Tagatay');
  await press(page, 'Humanap ng pasyalan sa “Tagatay”');
  await see(page, 'Hindi ko mahanap ang “Tagatay”. Tingnan ang spelling at subukan ulit.');
  await press(page, /^Tagaytay/);
  await see(page, 'Sky Ranch');
  await page.getByLabel('Saan mo gustong gumala?').fill('zzqq');
  await press(page, 'Hanapin');
  await see(page, /^Hindi ko mahanap ang “zzqq”/);
  await expect(button(page, 'Hanapin sa Google Maps: zzqq')).toBeVisible();
});

test('filters by what the user said they like', async ({ page }) => {
  await serveLists(page);
  await page.goto('/');
  await press(page, 'Sabihin');
  await page.getByLabel('Saan ka pupunta?').fill('Gala sa Tagaytay, beach at kainan');
  await see(page, 'Kainan, Beach');
  await press(page, 'Tama, tuloy');
  await see(page, 'Bulalohan');
  await see(page, 'Beach 1');
  await expect(page.getByText('Sky Ranch', { exact: true })).toHaveCount(0);
  await press(page, 'Ipakita pa (6)');
  await see(page, 'Beach 25');
});

test('needs internet the first time, then opens the saved list', async ({ page }) => {
  await page.goto('/explore/new?q=Tagaytay');
  await see(page, /^Kailangan ng internet sa unang hanap/);
  const asked = await serveLists(page);
  await press(page, 'Hanapin');
  await see(page, 'Sky Ranch');
  expect(asked).toEqual(['index', 'r1']);

  await page.route(/jsdelivr|githubusercontent/, (route) => route.abort());
  await reopen(page, '/explore/new?q=Tagaytay');
  await see(page, 'Sky Ranch');
});

test('stops at ten places', async ({ page }) => {
  await serveLists(page);
  await page.goto('/explore/new?q=Tagaytay&likes=dagat');
  await see(page, 'Beach 1');
  for (let i = 0; i < 10; i += 1) {
    await page.clock.runFor(500);
    await page.getByRole('button', { name: 'Isama', exact: true }).first().click();
  }
  await see(page, 'Hanggang 10 hinto lang bawat lakad');
  await expect(button(page, 'Isama')).toBeDisabled();
  await press(page, 'Idagdag ang 10 lugar');
  await see(page, 'Buuin ang lakad');
});
