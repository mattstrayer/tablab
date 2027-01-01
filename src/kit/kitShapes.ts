// Outlines the kit's pieces are drawn with, as SVG path data.

const n = (value: number): string => String(Math.round(value * 100) / 100);

/**
 * The side of an upright cylinder under the ellipse of its top: down from the ellipse's left end,
 * round the near edge of the bottom, up, and back along the near edge of the top.
 */
export function cylinderSide(cx: number, cy: number, rx: number, ry: number, depth: number): string {
  return `M${n(cx - rx)} ${n(cy)} v${n(depth)} a${n(rx)} ${n(ry)} 0 0 0 ${n(rx * 2)} 0 v${n(-depth)} a${n(rx)} ${n(ry)} 0 0 1 ${n(-rx * 2)} 0 z`;
}

/** The near half of an ellipse, left end to right end. */
export function nearArc(cx: number, cy: number, rx: number, ry: number): string {
  return `M${n(cx - rx)} ${n(cy)} a${n(rx)} ${n(ry)} 0 0 0 ${n(rx * 2)} 0`;
}

/** A point on an ellipse, `degrees` clockwise from its right end. */
export function onEllipse(cx: number, cy: number, rx: number, ry: number, degrees: number): { x: number; y: number } {
  const angle = (degrees * Math.PI) / 180;
  return { x: cx + rx * Math.cos(angle), y: cy + ry * Math.sin(angle) };
}

/** A slice of an ellipse from its middle, between two angles clockwise from its right end. */
export function slice(cx: number, cy: number, rx: number, ry: number, from: number, to: number): string {
  const start = onEllipse(cx, cy, rx, ry, from);
  const end = onEllipse(cx, cy, rx, ry, to);
  return `M${n(cx)} ${n(cy)} L${n(start.x)} ${n(start.y)} A${n(rx)} ${n(ry)} 0 0 1 ${n(end.x)} ${n(end.y)} z`;
}

/** The raised bell of a cymbal: a dome `height` tall over an ellipse. */
export function dome(cx: number, cy: number, rx: number, ry: number, height: number): string {
  const lift = height * 1.34;
  return `M${n(cx - rx)} ${n(cy)} C${n(cx - rx)} ${n(cy - lift)} ${n(cx + rx)} ${n(cy - lift)} ${n(cx + rx)} ${n(cy)} A${n(rx)} ${n(ry)} 0 0 1 ${n(cx - rx)} ${n(cy)} z`;
}

/** Where the tension lugs show on the near side of a drum, as degrees either side of the middle of its front. */
export interface Lug {
  x: number;
  /** How far the near edge of the drum has come forward at this lug. */
  forward: number;
  /** The lug's width, narrower towards the sides where it is seen edge on. */
  width: number;
}

export function lugsOf(cx: number, rx: number, ry: number, degrees: readonly number[]): Lug[] {
  return degrees.map((degree) => {
    const angle = (degree * Math.PI) / 180;
    return { x: cx + rx * Math.sin(angle), forward: ry * Math.cos(angle), width: 3 + 5 * Math.cos(angle) };
  });
}

export const polygon = (points: ReadonlyArray<readonly [number, number]>): string =>
  points.map(([x, y]) => `${n(x)},${n(y)}`).join(' ');
