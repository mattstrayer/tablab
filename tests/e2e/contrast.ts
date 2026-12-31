import type { Page } from '@playwright/test';

export interface ContrastReading {
  what: string;
  ratio: number;
}

/**
 * WCAG contrast ratios of what the page really draws: the colour of each element's text against
 * the colour behind it, and of each control's outline against the panel it sits on.
 */
export async function contrastReadings(page: Page, textSelectors: string[], outlineSelectors: string[]): Promise<ContrastReading[]> {
  return page.evaluate(
    ({ textSelectors, outlineSelectors }) => {
      type Rgba = [number, number, number, number];
      const parse = (css: string): Rgba => {
        const numbers = css.match(/[\d.]+/g)!.map(Number);
        return [numbers[0], numbers[1], numbers[2], numbers.length > 3 ? numbers[3] : 1];
      };
      const over = (top: Rgba, below: Rgba): Rgba => {
        const alpha = top[3] + below[3] * (1 - top[3]);
        const mix = (i: number) => (top[i] * top[3] + below[i] * below[3] * (1 - top[3])) / alpha;
        return [mix(0), mix(1), mix(2), alpha];
      };
      const backgroundBehind = (element: Element): Rgba => {
        const layers: Rgba[] = [];
        for (let node: Element | null = element; node; node = node.parentElement) {
          layers.push(parse(getComputedStyle(node).backgroundColor));
        }
        return layers.reduceRight((below, layer) => over(layer, below), [255, 255, 255, 1] as Rgba);
      };
      const luminance = ([r, g, b]: Rgba): number => {
        const lin = (v: number) => {
          const c = v / 255;
          return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        };
        return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
      };
      const ratio = (a: Rgba, b: Rgba): number => {
        const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
        return (light + 0.05) / (dark + 0.05);
      };
      const readings: { what: string; ratio: number }[] = [];
      const name = (element: Element) => `${element.tagName.toLowerCase()} "${(element.textContent ?? '').trim().slice(0, 24)}"`;
      const visible = (element: Element) => {
        const box = element.getBoundingClientRect();
        return box.width > 0 && box.height > 0 && !(element as HTMLInputElement).disabled;
      };
      for (const selector of textSelectors) {
        for (const element of document.querySelectorAll(selector)) {
          if (!visible(element)) continue;
          const style = getComputedStyle(element);
          const text = over(parse(style.color), backgroundBehind(element));
          readings.push({ what: `text of ${name(element)}`, ratio: ratio(text, backgroundBehind(element)) });
        }
      }
      for (const selector of outlineSelectors) {
        for (const element of document.querySelectorAll(selector)) {
          if (!visible(element)) continue;
          const outline = parse(getComputedStyle(element).borderTopColor);
          // An element with no visible outline of its own (a filled button) is seen by its fill instead.
          const edge = getComputedStyle(element).borderTopWidth === '0px' ? parse(getComputedStyle(element).backgroundColor) : outline;
          readings.push({ what: `outline of ${name(element)}`, ratio: ratio(edge, backgroundBehind(element.parentElement!)) });
        }
      }
      return readings;
    },
    { textSelectors, outlineSelectors },
  );
}
