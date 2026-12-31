import type { Page } from '@playwright/test';

/**
 * The bar numbers alphaTab prints at the start of each line of notation. It numbers only the
 * first bar of a line, so one entry means the notation is one line and several mean it wrapped.
 */
export const lineStartNumbers = (page: Page) => () =>
  page.locator('.score-host svg text').evaluateAll((texts) =>
    texts.map((text) => text.textContent ?? '').filter((text) => /^\d+$/.test(text)),
  );

/**
 * Whether every line, stem and beam of the notation ends above the bottom of its box. The line
 * scrolls sideways, so only the height is held against the box. Music-font glyphs are left out:
 * their boxes are the font's line height, far below the ink.
 */
export const notationFitsItsBoxVertically = (page: Page) => () =>
  page.evaluate(() => {
    const box = document.querySelector('[data-testid="score"]')!.getBoundingClientRect();
    const shapes = document.querySelectorAll('.score-host svg rect, .score-host svg path');
    return shapes.length > 0 && [...shapes].every((shape) => shape.getBoundingClientRect().bottom <= box.bottom + 1);
  });
