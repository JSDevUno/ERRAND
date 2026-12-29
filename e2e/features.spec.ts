import { readFileSync } from 'node:fs';

import { button, expect, plan, press, reopen, see, test } from './helpers';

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
  await reopen(page, '/');
  await press(page, /^Buksan ang/);
  await press(page, 'Mapa');
  await context.route(/google\.com/, (route) => route.fulfill({ body: 'maps' }));
  const [maps] = await Promise.all([context.waitForEvent('page'), press(page, 'Google Maps')]);
  expect(maps.url()).toContain('travelmode=two-wheeler');
  expect(maps.url()).toContain('avoid=highways');
});

test('knows holidays and weekends when choosing a day', async ({ page }) => {
  await page.clock.setSystemTime(new Date('2026-12-29T07:00:00+08:00'));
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
  await page.unroute(/openfreemap|valhalla|nominatim|githubusercontent|jsdelivr/);
  await page.route(/openfreemap|githubusercontent|jsdelivr/, (route) => route.abort());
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
  await page.getByLabel('Magkano, ₱').fill('125.50');
  await press(page, 'Tama ang oras');
  await see(page, /Huling tiningnan/);
  await press(page, 'Ilagay sa lakad');
  await press(page, 'Pumili ng lugar para sa Simbahan');
  await press(page, 'Kahit saan malapit');
  await page.screenshot({ path: 'test-results/build.png' });
  await press(page, 'Ayusin ang ruta');
  await see(page, 'Ito ang ruta mo');
  await see(page, /Kabuuan ₱126/);
});

test('changes language and deletes everything', async ({ page }) => {
  await plan(page, 'Botika');
  await reopen(page, '/settings');
  await page.getByRole('switch', { name: 'English' }).click();
  await see(page, 'App settings');
  await page.screenshot({ path: 'test-results/settings.png' });
  await reopen(page);
  await see(page, 'Where to?');
  await see(page, 'E-Lakad');
  await see(page, 'Pharmacy');
  await reopen(page, '/settings');
  await press(page, 'Delete all data');
  await press(page, 'Delete everything');
  await see(page, 'Ayos ng app');
  await reopen(page);
  await see(page, 'Wala pang lakad');
});

test('plans with what the user says a stop needs', async ({ page }) => {
  await plan(page, 'Barangay', { Barangay: 'Kahit saan malapit' });
  await press(page, 'Baguhin');
  await press(page, 'Barangay');
  await press(page, /^Kailangan muna/);
  await page.getByRole('checkbox', { name: 'Valid ID' }).click();
  await page.getByRole('checkbox', { name: 'Cedula' }).click();
  await page.getByLabel('Ibang gamit').fill('Sulat ng kapitbahay');
  await press(page, 'Idagdag');
  await press(page, 'Bumalik');
  await press(page, 'Laging ganito');
  await see(page, 'Naka-save na');
  await page.screenshot({ path: 'test-results/teach.png' });
  await press(page, 'Ilagay sa lakad');
  await press(page, 'Ayusin ang ruta');
  await press(page, 'Ayusin');
  await see(page, 'Kailangan ng Cedula sa Barangay');
  await see(page, 'Kailangan ng Sulat ng kapitbahay sa Barangay');
  await press(page, 'Meron ako nito');
  await press(page, 'Idagdag ang City Hall');
  await press(page, 'Kahit saan malapit');
  // The City Hall asks for an ID too.
  await press(page, 'Meron ako nito');
  await see(page, 'Kasya na ang lakad mo.');
  await page.screenshot({ path: 'test-results/missing.png' });

  // The next trip already knows, and brings the City Hall along.
  await reopen(page, '/speak');
  await page.getByLabel('Saan ka pupunta?').fill('Barangay');
  await see(page, 'Dagdag, para sa Cedula');
});

test('teaches the app a new kind of stop', async ({ page }) => {
  await page.goto('/');
  await press(page, 'Buuin');
  await press(page, 'Magdagdag');
  await press(page, 'Ibang lugar');
  await page.getByLabel('Pangalan', { exact: true }).fill('Mananahi');
  await press(page, 'Laging ganito');
  await see(page, 'Naka-save na');
  await reopen(page, '/speak');
  await page.getByLabel('Saan ka pupunta?').fill('Mananahi ng 3 PM');
  await see(page, '1 hinto ang nakuha');
  await reopen(page, '/values');
  await see(page, 'Mananahi');
  await page.screenshot({ path: 'test-results/values.png' });
  await press(page, 'Alisin ang Mananahi');
  await see(page, /Pindutin ang Laging ganito/);
});

test('gets new rules from the internet without a new app', async ({ page }) => {
  const rules = JSON.parse(readFileSync('rules.json', 'utf8')) as {
    revision: number;
    vehicle: { expresswayMinCc: number };
  };
  rules.revision += 1;
  rules.vehicle.expresswayMinCc = 150;
  await page.route(/githubusercontent/, (route) => route.fulfill({ json: rules }));
  await page.goto('/values');
  await see(page, new RegExp(`bersyon ${rules.revision}`));
  await page.goto('/ride/default');
  await press(page, 'Motor');
  await see(page, 'Puwede sa expressway');

  // Kept for later, also when GitHub cannot be reached.
  await page.route(/githubusercontent/, (route) => route.abort());
  await page.goto('/values');
  await see(page, new RegExp(`bersyon ${rules.revision}`));
  await page.route(/githubusercontent/, (route) => route.fulfill({ body: '{"broken":' }));
  await press(page, 'Tingnan kung may bago');
  await see(page, /May mali sa bagong file/);
  await see(page, new RegExp(`bersyon ${rules.revision}`));
});

test('uses a fare the user corrected', async ({ page }) => {
  await page.goto('/values');
  await page.getByLabel('Unang pamasahe, ₱').fill('500');
  await reopen(page, '/items');
  for (const name of ['Valid ID', 'Cash']) await page.getByRole('checkbox', { name }).click();
  await plan(page, 'PSA');
  await see(page, /Pamasahe, tantiya ₱1,0\d\d/);
});

test('asks why the user goes to an office, and shows the right papers', async ({ page }) => {
  await plan(page, 'Passport', {}, true);
  await see(page, 'Sa mga opisina');
  await see(page, 'Idinagdag para makuha ang Birth certificate.');
  await page.screenshot({ path: 'test-results/office.png', fullPage: true });

  // A renewal needs the old passport, not the PSA.
  await press(page, 'Renewal ng passport');
  await expect(page.getByText('Idinagdag para makuha ang Birth certificate.')).toHaveCount(0);
  await see(page, /Kasalukuyang ePassport/);
  await see(page, /Nasuri sa opisyal na site/);
  await press(page, 'Wala pa');
  await see(page, /Mag-book muna bago pumunta/);
  await press(page, 'Ayusin ang ruta');
  await press(page, 'Ayusin');
  await press(page, 'Meron ako nito');
  await press(page, 'Balik sa ticket');
  await see(page, /Wala ka pang appointment sa DFA/);
  await press(page, 'Lakad na');
  await see(page, /Kasalukuyang ePassport/);
  await page.screenshot({ path: 'test-results/office-before.png', fullPage: true });
});
