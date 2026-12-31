export type Rgb = [number, number, number];

/** Reads a computed CSS colour, `rgb(224, 0, 36)`, or a hex colour, `#e00024`. */
export function parseColour(css: string): Rgb {
  if (css.startsWith('#')) return [1, 3, 5].map((i) => parseInt(css.slice(i, i + 2), 16)) as Rgb;
  const [r, g, b] = css.match(/[\d.]+/g)!.map(Number);
  return [r, g, b];
}

const linear = (channel: number): number => {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

/** WCAG contrast ratio between two colours. */
export function contrastRatio(a: Rgb, b: Rgb): number {
  const luminance = ([r, g, b]: Rgb) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

// Björn Ottosson's OKLab (https://bottosson.github.io/posts/oklab/), the space CSS Color 4 mixes in.
// Unlike a WCAG ratio, which sees only lightness, its distance also counts a change of hue, which is
// how a red light stands apart from a gold cymbal of about the same lightness.
function oklab([r, g, b]: Rgb): [number, number, number] {
  const [lr, lg, lb] = [linear(r), linear(g), linear(b)];
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** How far apart two colours look: the distance between them in OKLab. */
export function colourDistance(a: Rgb, b: Rgb): number {
  const [p, q] = [oklab(a), oklab(b)];
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

/** A strong red: a hue within 20 degrees of pure red, at HSL saturation 0.6 or more. */
export function isRed([r, g, b]: Rgb): boolean {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max !== r || max === min) return false;
  const hue = (60 * (g - b)) / (max - min);
  const lightness = (max + min) / 2 / 255;
  const saturation = (max - min) / 255 / (1 - Math.abs(2 * lightness - 1));
  return Math.abs(hue) <= 20 && saturation >= 0.6;
}
