import { expect, planPassport, test } from './helpers';

/** Same "random" taps every run, so a failure can be repeated. */
function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
}

for (const seed of [1, 2, 3, 4]) {
  test(`never crashes or gets stuck, random user ${seed}`, async ({ page, context }) => {
    test.setTimeout(180_000);
    const random = createRandom(seed);
    await context.route(/google\.com/, (route) => route.fulfill({ body: 'maps' }));
    context.on('page', (popup) => void popup.close());
    await planPassport(page);

    for (let step = 0; step < 150; step += 1) {
      const targets = page
        .locator('[role=button]:not([aria-disabled=true]), [role=checkbox], [role=switch]')
        .filter({ visible: true });
      const count = await targets.count();
      expect(count, 'every screen offers a way to continue').toBeGreaterThan(0);
      const target = targets.nth(Math.floor(random() * count));
      await target.click({ timeout: 1500 }).catch(() => undefined);
      await page.clock.runFor(500 + Math.floor(random() * 5) * 60_000);
    }
    // Still alive, and the saved data still opens.
    await page.waitForTimeout(400);
    await page.goto('/');
    await expect(page.getByRole('button').first()).toBeVisible();
  });
}
