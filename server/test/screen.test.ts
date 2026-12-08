import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crc32, inflateSync } from 'node:zlib';
import { parseBdf } from '../src/bdf.ts';
import { drawScreen } from '../src/screen.ts';
import type { Row } from '../src/summary.ts';

const WIDTH = 800;
const HEIGHT = 480;
const ROW_BYTES = WIDTH / 8;

type Chunk = { type: string; data: Buffer };

function chunks(png: Buffer): Chunk[] {
  assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const out: Chunk[] = [];
  for (let at = 8; at < png.length; ) {
    const length = png.readUInt32BE(at);
    const typeAndData = png.subarray(at + 4, at + 8 + length);
    assert.equal(png.readUInt32BE(at + 8 + length), crc32(typeAndData), 'chunk CRC');
    out.push({ type: typeAndData.subarray(0, 4).toString('latin1'), data: typeAndData.subarray(4) });
    at += 12 + length;
  }
  return out;
}

/** Decodes the screen into one boolean per pixel, true where it is black. */
function pixels(png: Buffer): boolean[][] {
  const idat = Buffer.concat(chunks(png).filter((c) => c.type === 'IDAT').map((c) => c.data));
  const raw = inflateSync(idat);
  const rows: boolean[][] = [];
  for (let y = 0; y < HEIGHT; y++) {
    const line = raw.subarray(y * (ROW_BYTES + 1), (y + 1) * (ROW_BYTES + 1));
    rows.push(Array.from({ length: WIDTH }, (_, x) => (line[1 + (x >> 3)] & (0x80 >> (x & 7))) === 0));
  }
  return rows;
}

function blackIn(grid: boolean[][], x0: number, y0: number, x1: number, y1: number): number {
  let n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (grid[y][x]) n++;
  return n;
}

const claude: Row = { name: 'Claude work', session: 12, session_reset: '18:00', weekly: 41, weekly_reset: 'Mon' };

test('an empty screen is an 800×480 grayscale PNG at bit depth 1', () => {
  const png = drawScreen([], 'Nov 26 18:00');
  const list = chunks(png);
  assert.deepEqual(
    list.map((c) => c.type),
    ['IHDR', 'IDAT', 'IEND'],
  );
  const ihdr = list[0].data;
  assert.equal(ihdr.readUInt32BE(0), WIDTH);
  assert.equal(ihdr.readUInt32BE(4), HEIGHT);
  assert.deepEqual([...ihdr.subarray(8)], [1, 0, 0, 0, 0]); // bit depth 1, grayscale, no interlace
  const raw = inflateSync(list[1].data);
  assert.equal(raw.length, HEIGHT * (ROW_BYTES + 1));
  for (let y = 0; y < HEIGHT; y++) assert.equal(raw[y * (ROW_BYTES + 1)], 0, `filter byte of row ${y}`);
});

test('the same rows and time give byte-identical images', () => {
  assert.deepEqual(drawScreen([claude], 'Nov 26 18:00'), drawScreen([claude], 'Nov 26 18:00'));
});

test('a changed percent changes the image', () => {
  assert.notDeepEqual(drawScreen([claude], 'Nov 26 18:00'), drawScreen([{ ...claude, weekly: 43 }], 'Nov 26 18:00'));
});

test('a session bar fills its track in proportion to its percent', () => {
  const grid = (session: number) => pixels(drawScreen([{ name: 'A', session, session_reset: '' }], ''));
  const [empty, sixty, full] = [grid(0), grid(60), grid(100)];
  // The track's inside rows: nearly white at 0%, nearly black at 100%, in the first cell.
  const inside = [...Array(HEIGHT).keys()].filter(
    (y) => blackIn(empty, 0, y, WIDTH / 2, y + 1) < 10 && blackIn(full, 0, y, WIDTH / 2, y + 1) > 300,
  );
  assert.ok(inside.length > 0, 'found the track');
  const ink = (g: boolean[][]) => inside.reduce((n, y) => n + blackIn(g, 0, y, WIDTH / 2, y + 1), 0);
  const fraction = (ink(sixty) - ink(empty)) / (ink(full) - ink(empty));
  assert.ok(Math.abs(fraction - 0.6) < 0.02, `fill fraction ${fraction}`);
});

test('a character the font lacks draws as ?', () => {
  assert.deepEqual(drawScreen([{ name: 'a☃b' }], ''), drawScreen([{ name: 'a?b' }], ''));
});

test('a name longer than its cell draws nothing in the next column', () => {
  const grid = pixels(drawScreen([{ name: 'W'.repeat(80) }], ''));
  assert.ok(blackIn(grid, 0, 0, WIDTH / 2, 60) > 0);
  assert.equal(blackIn(grid, WIDTH / 2, 0, WIDTH, 60), 0);
});

test('seven rows draw only the first six', () => {
  const six = Array.from({ length: 6 }, (_, i): Row => ({ name: `Row ${i}`, weekly: 10 * i }));
  assert.deepEqual(drawScreen([...six, { name: 'Seventh', weekly: 99 }], 'x'), drawScreen(six, 'x'));
});

test('the BDF parser reads a glyph box and bitmap', () => {
  const font = parseBdf(`STARTFONT 2.1
FONTBOUNDINGBOX 4 3 0 -1
STARTPROPERTIES 2
FONT_ASCENT 2
FONT_DESCENT 1
ENDPROPERTIES
CHARS 1
STARTCHAR A
ENCODING 65
DWIDTH 4 0
BBX 3 2 1 -1
BITMAP
A0
40
ENDCHAR
ENDFONT
`);
  assert.equal(font.ascent, 2);
  assert.equal(font.height, 3);
  assert.deepEqual(font.glyphs.get(65), { width: 3, height: 2, xOffset: 1, yOffset: -1, advance: 4, rows: [0xa0, 0x40], rowBits: 8 });
});
