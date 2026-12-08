import { readFileSync } from 'node:fs';

/** One glyph's bitmap. Each row holds `rowBits` bits, left-aligned, with the leftmost pixel in the highest bit. */
export type Glyph = {
  width: number;
  height: number;
  xOffset: number;
  yOffset: number;
  advance: number;
  rows: number[];
  rowBits: number;
};

export type Font = { ascent: number; height: number; glyphs: Map<number, Glyph> };

/** Parses the subset of BDF that Spleen's fonts use: font ascent and descent, and each glyph's box and bitmap. */
export function parseBdf(text: string): Font {
  const glyphs = new Map<number, Glyph>();
  let ascent = 0;
  let descent = 0;
  let code = -1;
  let advance = 0;
  let box = [0, 0, 0, 0];
  let rows: number[] | undefined;
  let rowBits = 0;
  for (const line of text.split('\n')) {
    const [key, ...args] = line.trim().split(/\s+/);
    if (rows) {
      if (key === 'ENDCHAR') {
        if (code >= 0) {
          const [width, height, xOffset, yOffset] = box;
          glyphs.set(code, { width, height, xOffset, yOffset, advance, rows, rowBits });
        }
        rows = undefined;
      } else {
        rowBits = key.length * 4;
        rows.push(parseInt(key, 16));
      }
      continue;
    }
    if (key === 'FONT_ASCENT') ascent = Number(args[0]);
    else if (key === 'FONT_DESCENT') descent = Number(args[0]);
    else if (key === 'ENCODING') code = Number(args[0]);
    else if (key === 'DWIDTH') advance = Number(args[0]);
    else if (key === 'BBX') box = args.map(Number);
    else if (key === 'BITMAP') rows = [];
  }
  return { ascent, height: ascent + descent, glyphs };
}

export function loadFont(file: string): Font {
  return parseBdf(readFileSync(new URL(`../fonts/${file}`, import.meta.url), 'utf8'));
}
