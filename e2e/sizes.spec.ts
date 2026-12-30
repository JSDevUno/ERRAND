import type { Page } from '@playwright/test';

import { depart, expect, planPassport, press, reopen, see, serveLists, test } from './helpers';

const SIZES = {
  'small phone': { width: 320, height: 568 },
  'common phone': { width: 360, height: 740 },
  'big phone': { width: 430, height: 932 },
  'split screen': { width: 360, height: 420 },
  foldable: { width: 673, height: 841 },
  'tablet on its side': { width: 1280, height: 800 },
};

/** Grows letters the way Android does, up to the limits set in the app's text parts. */
const growText = (page: Page) =>
  page.evaluate(() => {
    const texts = [...document.querySelectorAll<HTMLElement>('[dir=auto], input, textarea')];
    const sizes = texts.map((text) => {
      const { fontSize, lineHeight, fontFamily } = getComputedStyle(text);
      // Labels inside drawings keep their size.
      const isLabel = parseFloat(fontSize) <= 12;
      const by = isLabel ? 1 : /bungee/i.test(fontFamily) ? 1.2 : 1.4;
      return [parseFloat(fontSize) * by, parseFloat(lineHeight) * by] as const;
    });
    texts.forEach((text, index) => {
      text.style.fontSize = `${sizes[index]![0]}px`;
      if (sizes[index]![1]) text.style.lineHeight = `${sizes[index]![1]}px`;
    });
  });

/** Anything a person could not read or press on this screen. */
const findProblems = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = [];
    const wide = innerWidth;
    const isShown = (element: Element) => element.checkVisibility({ checkOpacity: true });
    const nameOf = (element: Element) =>
      (element.getAttribute('aria-label') ?? element.textContent ?? '').slice(0, 40);
    const scrollers = (element: Element | null): boolean => {
      for (let at = element?.parentElement; at; at = at.parentElement) {
        if (/auto|scroll/.test(getComputedStyle(at).overflowX) && at.scrollWidth > at.clientWidth)
          return true;
      }
      return false;
    };
    for (const text of document.querySelectorAll('[dir=auto]')) {
      if (!isShown(text) || !text.textContent) continue;
      const box = text.getBoundingClientRect();
      if ((box.left < -1 || box.right > wide + 1) && !scrollers(text)) {
        found.push(`off the screen: ${nameOf(text)}`);
      }
      if (text.scrollWidth > text.clientWidth + 2 && getComputedStyle(text).display !== 'inline') {
        found.push(`cut or spilling: ${nameOf(text)}`);
      }
      // Words must not break in the middle.
      for (const node of text.childNodes) {
        if (node.nodeType !== Node.TEXT_NODE) continue;
        for (const word of (node.textContent ?? '').matchAll(/[^\s-]+/g)) {
          const range = document.createRange();
          range.setStart(node, word.index);
          range.setEnd(node, word.index + word[0].length);
          const lines = new Set([...range.getClientRects()].map((line) => Math.round(line.top)));
          if (lines.size > 1) found.push(`broken word: ${word[0]}`);
        }
      }
      // Text taller than the box that holds it.
      for (let at = text.parentElement; at; at = at.parentElement) {
        const style = getComputedStyle(at);
        if (/auto|scroll/.test(style.overflowY)) break;
        const holder = at.getBoundingClientRect();
        if (style.transform !== 'none' || holder.height === 0) break;
        if (box.bottom > holder.bottom + 3 || box.top < holder.top - 3) {
          found.push(`does not fit its box: ${nameOf(text)}`);
          break;
        }
      }
    }
    for (const button of document.querySelectorAll('[role=button],[role=checkbox],[role=switch]')) {
      if (!isShown(button)) continue;
      const box = button.getBoundingClientRect();
      if (box.width < 36 || box.height < 40) {
        found.push(
          `small to press: ${nameOf(button)} ${Math.round(box.width)}x${Math.round(box.height)}`,
        );
      }
    }
    // The part between header and footer must stay usable.
    for (const area of document.querySelectorAll('*')) {
      if (!isShown(area) || !/auto|scroll/.test(getComputedStyle(area).overflowY)) continue;
      if (area.scrollHeight > area.clientHeight + 4 && area.clientHeight < 100) {
        found.push(`little room to scroll: ${area.clientHeight}`);
      }
    }
    return [...new Set(found)];
  });

async function checkSizes(page: Page, paths: readonly string[], report: string[]): Promise<void> {
  await page.waitForTimeout(400);
  for (const path of paths) {
    const open = async () => {
      await page.goto(path);
      await page.waitForTimeout(400);
    };
    const look = async (name: string) => {
      const at = `${path.split('/').slice(0, 2).join('/')} ${name}`;
      for (const problem of await findProblems(page)) report.push(`${at}: ${problem}`);
      if (process.env.SHOTS) {
        await page.screenshot({ path: `${process.env.SHOTS}/${at.replace(/[/, ]+/g, '-')}.png` });
      }
    };
    await open();
    for (const [name, size] of Object.entries(SIZES)) {
      await page.setViewportSize(size);
      await page.waitForTimeout(150);
      await look(name);
    }
    for (const [name, size] of Object.entries(SIZES)) {
      await page.setViewportSize(size);
      await open();
      await growText(page);
      await look(`${name}, large text`);
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
}

for (const language of ['fil', 'en'] as const) {
  test(`every screen fits every size, ${language}`, async ({ page }) => {
    test.setTimeout(900_000);
    const report: string[] = [];
    await serveLists(page);
    await planPassport(page);
    // From here on, the way it looks before the AI is downloaded.
    await page.addInitScript(() => Object.assign(window, { isAiMissing: true }));
    const id = page.url().split('/').pop()!;
    await reopen(page, `/build/${id}`);
    await press(page, 'DFA');
    await page.waitForURL(/stop=/);
    const stop = new URL(page.url()).searchParams.get('stop')!;
    if (language === 'en') {
      await reopen(page, '/settings');
      await page.getByRole('switch', { name: 'English' }).click();
    }
    const planned = ['build', 'ticket', 'before', 'days', 'map', 'why', 'planb', 'ride', 'rides'];
    await checkSizes(
      page,
      [
        '/',
        '/speak',
        '/items',
        '/settings',
        '/values',
        '/import',
        '/ride/default',
        ...planned.map((screen) => `/${screen}/${id}`),
        `/share/${id}`,
        `/fix/${id}`,
        `/add/${id}`,
        `/stop/${id}?stop=${stop}`,
        `/needs/${id}?stop=${stop}&side=needs`,
        `/place/${id}?for=${stop}`,
        `/ask/${id}`,
        `/explore/${id}`,
        `/explore/${id}?q=Tagaytay`,
        `/explore/${id}?q=San%20Jose`,
        `/explore/${id}?q=Tagatay`,
      ],
      report,
    );
    await reopen(page, `/ticket/${id}`);
    if (language === 'fil') {
      await depart(page);
    } else {
      await press(page, "Let's go");
      await press(page, /^(Ready, go|Go, )/);
      await see(page, 'On the trip');
    }
    await checkSizes(
      page,
      [`/go/${id}`, `/problem/${id}`, `/replan/${id}?stop=${stop}`, `/done/${id}`],
      report,
    );
    expect(report).toEqual([]);
  });
}
