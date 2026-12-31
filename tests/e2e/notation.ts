import type { Page } from '@playwright/test';

/**
 * The bar numbers alphaTab prints at the start of each line of notation. It numbers only the
 * first bar of a line, so one entry means the notation is one line and several mean it wrapped.
 */
export const lineStartNumbers = (page: Page) => () =>
  page.locator('.score-host svg text').evaluateAll((texts) =>
    texts.map((text) => text.textContent ?? '').filter((text) => /^\d+$/.test(text)),
  );
