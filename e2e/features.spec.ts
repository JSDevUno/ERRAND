import { button, expect, plan, press, see, test } from './helpers';

test('keeps a small motorcycle off expressways', async ({ page, context }) => {
  await plan(page, 'Naka-motor ako. Bangko, tapos DFA', { Bangko: 'Ayala, Makati' });
  await press(page, 'Ayusin');
  await press(page, 'Baguhin ang lakad');
  await press(page, /Sakay: Motor 155/);
  await see(page, 'Bawal sa expressway');
  await page.screenshot({ path: 'test-results/ride.png' });
  await press(page, 'Kotse');
  await see(page, 'Ilagay para maiwasan ang coding.');
  await press(page, 'Motor');
  await press(page, 'Sa lakad na ito');
  await see(page, 'Buuin ang lakad');

  await page.goto('/items');
  for (const name of ['Valid ID', 'Birth certificate']) {
    await page.getByRole('checkbox', { name }).click();
  }
  await page.goto('/');
  await press(page, /^Buksan ang/);
  await press(page, 'Mapa');
  await context.route(/google\.com/, (route) => route.fulfill({ body: 'maps' }));
  const [maps] = await Promise.all([context.waitForEvent('page'), press(page, 'Google Maps')]);
  expect(maps.url()).toContain('travelmode=two-wheeler');
  expect(maps.url()).toContain('avoid=highways');
});

test('knows holidays and weekends when choosing a day', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-29T07:00:00+08:00'));
  await plan(page, 'PSA');
  await press(page, 'Ayusin');
  await press(page, 'Meron ako nito');
  await press(page, 'Baguhin ang lakad');
  await press(page, /Anong araw\?/);
  await see(page, 'Rizal Day');
  await see(page, 'Last Day of the Year');
  await see(page, "New Year's Day");
  await page.screenshot({ path: 'test-results/days.png' });
  await press(page, /Lun 4/);
  await press(page, 'Gamitin ang araw na ito');
  await see(page, 'Lunes, 4 Enero');
});

test('uses road times and real hours when online', async ({ page }) => {
  let roadCalls = 0;
  await page.unroute(/openfreemap|valhalla|nominatim/);
  await page.route(/openfreemap/, (route) => route.abort());
  await page.route(/valhalla/, async (route) => {
    roadCalls += 1;
    const { sources } = route.request().postDataJSON() as { sources: unknown[] };
    const row = sources.map(() => ({ time: 1260, distance: 9 }));
    await route.fulfill({ json: { sources_to_targets: sources.map(() => row) } });
  });
  await page.route(/nominatim/, (route) =>
    route.fulfill({
      json: [
        {
          display_name: 'PSA, East Avenue, Quezon City',
          lat: '14.6425',
          lon: '121.0478',
          extratags: { opening_hours: 'Mo-Fr 09:30-16:00', phone: '+63 2 8461 0500' },
        },
      ],
    }),
  );
  await page.goto('/items');
  for (const name of ['Valid ID', 'Cash']) await page.getByRole('checkbox', { name }).click();
  await plan(page, 'Naka-motor ako. PSA');
  await see(page, /totoong oras sa kalsada/);
  await see(page, /Hintay/);
  expect(roadCalls).toBeGreaterThan(0);
  await press(page, 'Lakad na');
  await expect(button(page, 'Tawagan')).toBeVisible();
});

test('says so clearly when there is no internet, and still plans', async ({ page, context }) => {
  await page.goto('/');
  await see(page, 'Saan tayo?');
  await press(page, 'Sabihin');
  await page.getByLabel('Saan ka pupunta?').fill('Botika tapos grocery');
  await press(page, 'Tama, tuloy');
  await press(page, 'Pumili kung saan ka aalis');
  await context.setOffline(true);
  await page.getByLabel('Hanapin ang lugar').fill('Megamall');
  await press(page, 'Hanapin');
  await see(page, /Tingnan ang internet/);
  await press(page, 'Cubao, Quezon City');
  await press(page, 'Ayusin ang ruta');
  await see(page, /Walang internet\. Tantiya lang/);
  await see(page, 'Botika');
  await context.setOffline(false);
});

test('shares a trip and opens it again without private details', async ({ page }) => {
  await page.addInitScript(() => {
    Object.assign(navigator, {
      share: (data: { text: string }) => {
        (window as unknown as { shared: string }).shared = data.text;
        return Promise.resolve();
      },
    });
  });
  await plan(page, 'Botika tapos grocery');
  await press(page, 'Lakad na');
  await press(page, 'Ibahagi');
  await page.screenshot({ path: 'test-results/share.png' });
  await press(page, 'Ipadala');
  const message = await page.evaluate(() => (window as unknown as { shared: string }).shared);
  const data = message.slice(message.indexOf('?d=') + 3);
  expect(decodeURIComponent(data)).not.toContain('Cubao');

  await page.goto(`/import?d=${data}`);
  await see(page, 'May nagbahagi');
  await press(page, 'Idagdag sa lakad ko');
  await see(page, 'Buuin ang lakad');

  await page.goto('/import?d=%7Bbad');
  await see(page, 'Hindi mabasa ang link na ito.');
});

test('adds and edits a stop by hand', async ({ page }) => {
  await page.goto('/');
  await press(page, 'Buuin');
  await press(page, 'Pumili kung saan ka aalis');
  await press(page, 'Quiapo, Manila');
  await press(page, 'Magdagdag muna ng hinto');
  await press(page, 'Simbahan');
  await see(page, 'Isang hinto');
  await page.screenshot({ path: 'test-results/stop.png' });
  await press(page, 'Dagdagan: Magkano');
  await see(page, '₱50');
  await press(page, 'Tama ang oras');
  await see(page, /Huling tiningnan/);
  await press(page, 'Ilagay sa lakad');
  await press(page, 'Pumili ng lugar para sa Simbahan');
  await press(page, 'Kahit saan malapit');
  await page.screenshot({ path: 'test-results/build.png' });
  await press(page, 'Ayusin ang ruta');
  await see(page, 'Ito ang ruta mo');
});

test('changes language and deletes everything', async ({ page }) => {
  await plan(page, 'Botika');
  await page.goto('/settings');
  await page.getByRole('switch', { name: 'English' }).click();
  await see(page, 'App settings');
  await page.screenshot({ path: 'test-results/settings.png' });
  await page.goto('/');
  await see(page, 'Where to?');
  await page.goto('/settings');
  await press(page, 'Delete all data');
  await press(page, 'Delete everything');
  await see(page, 'Ayos ng app');
  await page.goto('/');
  await see(page, 'Wala pang lakad');
});
