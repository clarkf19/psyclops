// Where things are on screen.
// Positions are in screen widths: x runs from 0 to 1, y from 0 to aspect (screen height / width).

export const SETTLE_MS = 1400; // the watch hangs still first, so the eyes can land on it
export const SWING_MS = 24000;
export const WATCH_MS = SETTLE_MS + SWING_MS;

const SWINGS = 3; // full left-right-left swings

/** Where the watch is, `ms` after it appears. It sweeps down the screen and back up again. */
export function watchAt(ms, aspect) {
  const t = Math.min(1, Math.max(0, (ms - SETTLE_MS) / SWING_MS));
  const down = 1 - Math.abs(1 - 2 * t);
  return [0.5 + 0.4 * Math.sin(2 * Math.PI * SWINGS * t), aspect * (0.13 + 0.74 * down)];
}

export const COLS = 4;
export const ROWS = 3;

/** The 12 places a card can lie. */
export function spots(aspect) {
  return Array.from({ length: COLS * ROWS }, (_, i) => [
    0.125 + 0.25 * (i % COLS),
    aspect * (0.18 + 0.32 * Math.floor(i / COLS)),
  ]);
}
