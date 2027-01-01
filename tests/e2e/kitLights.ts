import type { Page } from '@playwright/test';

/** How a light looked at the moment it turned on. */
export interface LitLook {
  /** The fade-in duration of the lit overlay. */
  fadeIn: string;
  /** The paint of each overlay drawn over the piece: a glow's fill, a ring's or the cross-stick's stroke. */
  overlays: string[];
  /** The fill of each state label shown, such as "open". */
  labels: string[];
  /** For an entry on the "other" strip, its background and text colours. */
  chip?: { background: string; text: string };
}

declare global {
  interface Window {
    __kitLit: { seen: Map<string, LitLook>; count: number };
  }
}

/**
 * Starts recording every light the kit turns on. A hit lights a piece for well under a second,
 * so polling the page can miss it; the observer sees each change of `data-lit`.
 * Each entry is keyed `piece:state` (or `other:name`).
 * Colours that fade in are read mid-fade, so a test of the chip's colours sets reduced motion.
 */
export async function watchKitLights(page: Page): Promise<void> {
  await page.evaluate(() => {
    const record = { seen: new Map<string, LitLook>(), count: 0 };
    window.__kitLit = record;
    const consider = (element: HTMLElement) => {
      if (element.dataset.lit !== 'true') return;
      const overlay = element.querySelector('.glow.active, .glow-ring.active');
      const fadeIn = overlay ? getComputedStyle(overlay).transitionDuration : '';
      const paint = (selector: string, property: 'fill' | 'stroke') =>
        [...element.querySelectorAll(selector)].map((painted) => getComputedStyle(painted)[property]);
      if (element.matches('.piece')) {
        record.seen.set(`${element.dataset.piece}:${element.dataset.state}`, {
          fadeIn,
          overlays: [...paint('.glow.active', 'fill'), ...paint('.glow-ring.active, .glow-stick.active', 'stroke')],
          labels: paint('.state-label.active', 'fill'),
        });
      } else {
        const style = getComputedStyle(element);
        record.seen.set(`other:${element.textContent?.trim()}`, {
          fadeIn,
          overlays: [],
          labels: [],
          chip: { background: style.backgroundColor, text: style.color },
        });
      }
      record.count += 1;
    };
    new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.type === 'attributes') consider(mutation.target as HTMLElement);
        // A sound the track's written notes did not name is added to the "other" strip already lit, so no attribute changes on it.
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

export const fadeInOf = (page: Page, name: string) => page.evaluate((key) => window.__kitLit.seen.get(key)?.fadeIn, name);

export const lookOf = (page: Page, name: string) => page.evaluate((key) => window.__kitLit.seen.get(key), name);

export const litLooks = (page: Page) => page.evaluate(() => [...window.__kitLit.seen.values()]);

/**
 * Every colour the kit is drawn in while nothing is lit: the fill and stroke of each shape that is
 * not a light, and each stop of a gradient a shape is painted with.
 */
export const unlitKitPaints = (page: Page) =>
  page.evaluate(() => {
    const shapes = [...document.querySelectorAll('.kit :is(path, ellipse, circle, rect, line, polygon)')].filter(
      (shape) => !shape.matches('.glow, .glow-ring, .glow-stick'),
    );
    const coloursOf = (paint: string): string[] => {
      const gradient = paint.match(/^url\("?[^#)]*#([^")]+)"?\)/)?.[1];
      if (!gradient) return [paint];
      return [...document.querySelectorAll(`#${gradient} stop`)].map((stop) => getComputedStyle(stop).stopColor);
    };
    const paints = shapes.flatMap((shape) => {
      const style = getComputedStyle(shape);
      // A line has no inside to fill.
      return shape.tagName === 'line' ? [style.stroke] : [style.fill, style.stroke];
    });
    return [...new Set(paints.flatMap(coloursOf))].filter((paint) => paint !== 'none');
  });
