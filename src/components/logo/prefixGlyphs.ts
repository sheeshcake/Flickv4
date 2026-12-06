/**
 * "2%" prefix for the Flick wordmark, drawn as blocky stroked paths so it
 * matches the F-L-I-C-K letterforms (same viewBox units as `logo-full.svg`).
 * Coordinates are negative: the original wordmark keeps its x-origin at 0 and
 * the prefix sits to its left.
 */
export const PREFIX_W = 1140;
export const PREFIX_GLYPH_H = 700;

export type PrefixStroke = {
  d: string;
  width: number;
  /** Path length in viewBox units; used as the dash length for the draw-on. */
  length: number;
  group: 'two' | 'percent';
};

const TWO_X = -PREFIX_W; // 2 spans x: -1140 .. -710
const PCT_X = -620; // % spans x: -620 .. -100

export const TWO_STROKES: PrefixStroke[] = [
  {
    d: `M${TWO_X} 60 H${TWO_X + 370} V330 H${TWO_X + 60} V640 H${TWO_X + 430}`,
    width: 120,
    length: 1630,
    group: 'two',
  },
];

export const PERCENT_STROKES: PrefixStroke[] = [
  {
    d: `M${PCT_X + 30} 30 H${PCT_X + 160} V160 H${PCT_X + 30} Z`,
    width: 60,
    length: 520,
    group: 'percent',
  },
  {
    d: `M${PCT_X + 40} 680 L${PCT_X + 480} 20`,
    width: 100,
    length: 795,
    group: 'percent',
  },
  {
    d: `M${PCT_X + 360} 540 H${PCT_X + 490} V670 H${PCT_X + 360} Z`,
    width: 60,
    length: 520,
    group: 'percent',
  },
];

/** Draw order for the splash animation. */
export const PREFIX_STROKES: PrefixStroke[] = [...TWO_STROKES, ...PERCENT_STROKES];
