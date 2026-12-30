import { button, expect, press, reopen, say, see, test } from './helpers';

const beforeDownload = () => Object.assign(window, { isAiMissing: true });

test('asks to download the AI on the first day, then reads a sentence', async ({ page }) => {
  await page.addInitScript(beforeDownload);
  await page.goto('/');
  await see(page, /2\.7 GB ang download, isang beses lang/);
  await page.screenshot({ path: 'test-results/ai-offer.png' });
  await press(page, 'I-download ngayon');
  await see(page, /^Dina-download, 40%/);
  await page.clock.runFor(2500);
  await expect(page.getByText('AI ng E-Lakad')).toHaveCount(0);
  await press(page, 'Sabihin');
  await expect(button(page, 'Intindihin')).toBeDisabled();
  await say(page, 'Botika ng 10 AM, tapos kay Ana');
  await see(page, '10:00 AM, eksakto');
  await see(page, '2 hinto ang nakuha');
  await page.screenshot({ path: 'test-results/ai-read.png' });
  await press(page, 'Alisin');
  await see(page, '1 hinto ang nakuha');
  // Changing the words needs a new reading.
  await page.getByLabel('Saan ka pupunta?').fill('Botika tapos gym');
  await expect(button(page, 'Intindihin')).toBeVisible();
});

test('remembers "later", and still lets the user tap stops', async ({ page }) => {
  await page.addInitScript(beforeDownload);
  await page.goto('/');
  await press(page, 'Mamaya na');
  await reopen(page, '/');
  await see(page, 'Wala pang lakad');
  await expect(page.getByText('AI ng E-Lakad')).toHaveCount(0);
  await press(page, 'Sabihin');
  await see(page, 'AI ng E-Lakad');
  await press(page, 'Pindutin na lang ang mga hinto');
  await see(page, 'Buuin ang lakad');
  await reopen(page, '/settings');
  await press(page, 'I-download ngayon');
  await press(page, 'Ihinto muna');
  await see(page, 'I-download ngayon');
});

test('says so when the sentence has nowhere to go', async ({ page }) => {
  await page.goto('/speak');
  await say(page, 'asdf qwerty');
  await see(page, /^Walang nakuhang pupuntahan/);
  // Changing the words hides the way out again, because the AI gets a new chance.
  await page.getByLabel('Saan ka pupunta?').fill('asdf qwerty zxcv');
  await expect(button(page, 'Pindutin na lang ang mga hinto')).toHaveCount(0);
  await press(page, 'Intindihin');
  await press(page, 'Pindutin na lang ang mga hinto');
  await see(page, 'Buuin ang lakad');
});

test('says so when the phone cannot run the AI', async ({ page }) => {
  await page.addInitScript(() => Reflect.deleteProperty(window, 'standInAi'));
  await page.goto('/speak');
  await see(page, 'Hindi ito gumagana sa device na ito.');
  await expect(button(page, 'Pindutin na lang ang mga hinto')).toBeVisible();
});
