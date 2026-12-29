import { button, expect, orderOf, plan, planPassport, press, see, test } from './helpers';

const PASSPORT = ['ATM', 'PSA', 'Parcel', 'Kain', 'DFA'];

test('plans a passport trip, runs it to the end, and repeats it', async ({ page }) => {
  await planPassport(page);
  const order = await orderOf(page, PASSPORT);
  expect(order.indexOf('ATM')).toBeLessThan(order.indexOf('PSA'));
  expect(order.indexOf('PSA')).toBeLessThan(order.indexOf('DFA'));
  await page.screenshot({ path: 'test-results/ticket.png' });

  await press(page, 'Bakit?');
  await see(page, /Nauna ang ATM dahil kailangan ang Cash sa PSA/);
  await page.screenshot({ path: 'test-results/why.png' });
  await press(page, 'Balik sa ticket');

  await press(page, 'Lakad na');
  await see(page, 'Bago umalis');
  await page.screenshot({ path: 'test-results/before.png' });
  await press(page, /May Plan B ka/);
  await see(page, /Lumipat sa PSA|Bumalik mamaya/);
  await page.screenshot({ path: 'test-results/planb.png' });
  await press(page, 'Sige, tandaan ito');
  await press(page, /Alis, kulang/);

  await see(page, 'Nasa lakad');
  await page.screenshot({ path: 'test-results/go.png' });
  while (!(await page.getByText(/Tapos na lahat ng hinto/).count())) {
    await page.clock.fastForward('20:00');
    await press(page, 'Nandito na');
    await page.clock.fastForward('15:00');
    await press(page, 'Tapos na');
  }
  await see(page, /Tapos na lahat ng hinto/);
  await press(page, 'Nakauwi na');
  await see(page, 'Nakauwi ka na');
  await page.screenshot({ path: 'test-results/done.png' });

  await press(page, 'Ulitin');
  await see(page, 'Buuin ang lakad');
  await press(page, 'Bumalik');
  await expect(page.getByRole('button', { name: 'Buksan ang DFA' })).toHaveCount(2);
});

test('moves to another branch when the PSA is closed', async ({ page }) => {
  await planPassport(page);
  await press(page, 'Lakad na');
  await press(page, /Alis, kulang/);
  await see(page, 'Nasa lakad');
  // Finish stops until the PSA is next.
  while (
    !(await page.getByText('PSA East Avenue, Quezon City').filter({ visible: true }).count())
  ) {
    await press(page, 'Nandito na');
    await press(page, 'Tapos na');
  }
  await press(page, 'May problema');
  await page.screenshot({ path: 'test-results/problem.png' });
  await press(page, 'Sarado o offline');
  await see(page, 'Bagong ruta');
  await see(page, /Lumipat sa PSA/);
  await page.screenshot({ path: 'test-results/replan.png' });
  await press(page, 'Sundan ito');
  await see(page, 'Nasa lakad');
  await expect(
    page.getByText('PSA East Avenue, Quezon City').filter({ visible: true }),
  ).toHaveCount(0);
});

test('moves a full office to another day', async ({ page }) => {
  await planPassport(page);
  await press(page, 'Lakad na');
  await press(page, /Alis, kulang/);
  while (
    !(await page.getByText('PSA East Avenue, Quezon City').filter({ visible: true }).count())
  ) {
    await press(page, 'Nandito na');
    await press(page, 'Tapos na');
  }
  await press(page, 'May problema');
  await press(page, 'Puno na');
  await see(page, 'Anong araw?');
  await press(page, 'Gamitin ang araw na ito');
  await see(page, 'Nasa lakad');
  await page.goto('/');
  await expect(page.getByRole('button', { name: /^Buksan ang/ })).toHaveCount(2);
});

test('continues where it stopped after the app is closed', async ({ page }) => {
  await planPassport(page);
  await press(page, 'Lakad na');
  await press(page, /Alis, kulang/);
  await press(page, 'Nandito na');
  await see(page, 'Nasa');
  await page.goto('/');
  await see(page, 'Tumatakbo ngayon');
  await press(page, 'Buksan ang DFA');
  await see(page, 'Nasa');
  await expect(button(page, 'Tapos na')).toBeVisible();
});

test('stops a trip halfway and keeps the plan', async ({ page }) => {
  await planPassport(page);
  await press(page, 'Lakad na');
  await press(page, /Alis, kulang/);
  await press(page, 'Itigil ang lakad');
  await see(page, /Mabubura ang progreso/);
  await press(page, 'Itigil ang lakad');
  await see(page, 'Saan tayo?');
  await expect(page.getByText('Tumatakbo ngayon').filter({ visible: true })).toHaveCount(0);
  await press(page, 'Buksan ang DFA');
  await see(page, 'Ito ang ruta mo');
});

test('makes room for a stop that did not fit', async ({ page }) => {
  await plan(page, 'Uwi bago 10:30 AM. Botika. Kung kaya, mag-grocery. Kung kaya, gym.', {
    Gym: 'Kahit saan malapit',
  });
  await see(page, /Hindi kasya ang/);
  await press(page, 'Ayusin');
  await see(page, 'Paano kakasya?');
  await page.screenshot({ path: 'test-results/fix.png' });
  await press(page, /^Uwi nang/);
  await press(page, 'Ayusin ang ruta');
  await see(page, 'Ito ang ruta mo');
});
