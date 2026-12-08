import { loadFont } from './bdf.ts';
import { Bitmap } from './bitmap.ts';
import { MAX_ROWS, type Row } from './summary.ts';

/** The original TRMNL's panel. */
export const SCREEN_WIDTH = 800;
export const SCREEN_HEIGHT = 480;

const small = loadFont('spleen-8x16.bdf');
const medium = loadFont('spleen-12x24.bdf');
const large = loadFont('spleen-16x32.bdf');

const MARGIN = 16;
const COLUMNS = 2;
const CELL_WIDTH = (SCREEN_WIDTH - (COLUMNS + 1) * MARGIN) / COLUMNS;
const CELL_HEIGHT = 132;
const ROW_GAP = 8;
const TITLE_BAR_TOP = SCREEN_HEIGHT - 40;
const TRACK_HEIGHT = 12;

/** A labeled percent above a track filled to that percent. Returns the y below it. */
function bar(image: Bitmap, x: number, y: number, label: string, reset: string | undefined, pct: number): number {
  const value = `${pct}%`;
  const valueWidth = Bitmap.textWidth(medium, value);
  const right = x + CELL_WIDTH;
  image.text(medium, right - valueWidth, y, value);
  image.text(small, x, y + 6, reset ? `${label} · resets ${reset}` : label, right - valueWidth - 8);
  y += medium.height + 2;
  image.strokeRect(x, y, CELL_WIDTH, TRACK_HEIGHT);
  image.fillRect(x + 2, y + 2, Math.round(((CELL_WIDTH - 4) * pct) / 100), TRACK_HEIGHT - 4);
  return y + TRACK_HEIGHT + 10;
}

function cell(image: Bitmap, x: number, y: number, row: Row): void {
  const right = x + CELL_WIDTH;
  image.text(medium, x, y, row.name, right);
  y += medium.height + 4;
  if (row.session !== undefined) y = bar(image, x, y, 'Session', row.session_reset, row.session);
  if (row.weekly !== undefined) y = bar(image, x, y, 'Weekly', row.weekly_reset, row.weekly);
  if (row.spend !== undefined) {
    image.text(large, x, y, row.spend, right);
    image.text(small, x + Bitmap.textWidth(large, row.spend) + 8, y + 12, 'This month', right);
  }
}

/**
 * Draws the device screen as a 1-bit PNG: up to six rows in two columns, filled left to right, and a
 * title bar with "AI usage" and `updated`.
 */
export function drawScreen(rows: Row[], updated: string): Buffer {
  const image = new Bitmap(SCREEN_WIDTH, SCREEN_HEIGHT);
  rows.slice(0, MAX_ROWS).forEach((row, i) => {
    const x = MARGIN + (i % COLUMNS) * (CELL_WIDTH + MARGIN);
    const y = MARGIN + Math.floor(i / COLUMNS) * (CELL_HEIGHT + ROW_GAP);
    cell(image, x, y, row);
  });
  image.fillRect(0, TITLE_BAR_TOP, SCREEN_WIDTH, 2);
  const textTop = TITLE_BAR_TOP + (SCREEN_HEIGHT - TITLE_BAR_TOP - medium.height) / 2;
  image.text(medium, MARGIN, textTop, 'AI usage');
  image.text(medium, SCREEN_WIDTH - MARGIN - Bitmap.textWidth(medium, updated), textTop, updated);
  return image.png();
}
