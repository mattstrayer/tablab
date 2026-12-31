import type { Page } from '@playwright/test';

declare global {
  interface Window {
    __kitLit: { seen: Map<string, string>; count: number };
  }
}

/**
 * Starts recording every light the kit turns on. A hit lights a piece for well under a second,
 * so polling the page can miss it; the observer sees each change of `data-lit`.
 * Each entry is `piece:state` (or `other:name`) with the fade-in duration the lit overlay had when it lit.
 */
export async function watchKitLights(page: Page): Promise<void> {
  await page.evaluate(() => {
    const record = { seen: new Map<string, string>(), count: 0 };
    window.__kitLit = record;
    const consider = (element: HTMLElement) => {
      if (element.dataset.lit !== 'true') return;
      const overlay = element.querySelector('.glow.active, .glow-ring.active');
      const duration = overlay ? getComputedStyle(overlay).transitionDuration : '';
      const name = element.matches('.piece')
        ? `${element.dataset.piece}:${element.dataset.state}`
        : `other:${element.textContent?.trim()}`;
      record.seen.set(name, duration);
      record.count += 1;
    };
    new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.type === 'attributes') consider(mutation.target as HTMLElement);
        // An entry on the "other" strip is added already lit, so no attribute changes on it.
        for (const added of mutation.addedNodes) {
          if (added instanceof HTMLElement) added.querySelectorAll<HTMLElement>('[data-lit]').forEach(consider);
          if (added instanceof HTMLElement) consider(added);
        }
      }
    }).observe(document.body, { attributes: true, attributeFilter: ['data-lit'], childList: true, subtree: true });
  });
}

export const litNames = (page: Page) => () => page.evaluate(() => [...window.__kitLit.seen.keys()]);

export const litCount = (page: Page) => () => page.evaluate(() => window.__kitLit.count);

export const fadeInOf = (page: Page, name: string) => page.evaluate((key) => window.__kitLit.seen.get(key), name);
