import type { Page } from '@playwright/test';

/**
 * A point in the middle of the part of bar `bar` (numbered from 1) of the drum tab that is in view,
 * clear of the line names, in page coordinates: where a person would click to pick that bar.
 */
export const barPoint = (page: Page, bar: number) =>
  page.locator('.drum-tab-scroll').evaluate((view, bar) => {
    const drawn = view.querySelector(`.drum-tab-staff g[data-bar="${bar}"]`)!.getBoundingClientRect();
    const names = view.querySelector('.drum-tab-labels')!.getBoundingClientRect();
    const box = view.getBoundingClientRect();
    const left = Math.max(drawn.left, names.right);
    const right = Math.min(drawn.right, box.left + view.clientWidth);
    if (right - left < 4) throw new Error(`bar ${bar} of the drum tab is not in view`);
    return { x: (left + right) / 2, y: box.top + view.clientHeight / 2 };
  }, bar);
