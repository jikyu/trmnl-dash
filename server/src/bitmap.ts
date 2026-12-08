import { crc32, deflateSync } from 'node:zlib';
import type { Font } from './bdf.ts';

const QUESTION_MARK = 0x3f;

/**
 * A 1-bit image, white until drawn on. A set bit is white, as a grayscale PNG at bit depth 1 defines,
 * so the bytes go into the PNG unchanged.
 */
export class Bitmap {
  private readonly rowBytes: number;
  private readonly bits: Uint8Array;

  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    this.rowBytes = Math.ceil(width / 8);
    this.bits = new Uint8Array(this.rowBytes * height).fill(0xff);
  }

  private black(x: number, y: number): void {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    this.bits[y * this.rowBytes + (x >> 3)] &= ~(0x80 >> (x & 7));
  }

  fillRect(x: number, y: number, w: number, h: number): void {
    for (let row = y; row < y + h; row++) for (let col = x; col < x + w; col++) this.black(col, row);
  }

  strokeRect(x: number, y: number, w: number, h: number): void {
    this.fillRect(x, y, w, 1);
    this.fillRect(x, y + h - 1, w, 1);
    this.fillRect(x, y, 1, h);
    this.fillRect(x + w - 1, y, 1, h);
  }

  /** Width in pixels of `text` in `font`. */
  static textWidth(font: Font, text: string): number {
    let width = 0;
    for (const ch of text) width += (font.glyphs.get(ch.codePointAt(0)!) ?? font.glyphs.get(QUESTION_MARK)!).advance;
    return width;
  }

  /**
   * Draws `text` with its top at `y`. Pixels at or right of `clipRight` are not drawn, so text that does
   * not fit stops at that edge. A character the font lacks draws as "?".
   */
  text(font: Font, x: number, y: number, text: string, clipRight = this.width): void {
    const baseline = y + font.ascent;
    let pen = x;
    for (const ch of text) {
      const glyph = font.glyphs.get(ch.codePointAt(0)!) ?? font.glyphs.get(QUESTION_MARK)!;
      const top = baseline - glyph.yOffset - glyph.height;
      glyph.rows.forEach((bits, row) => {
        for (let col = 0; col < glyph.width; col++) {
          const px = pen + glyph.xOffset + col;
          if (px < clipRight && bits & (1 << (glyph.rowBits - 1 - col))) this.black(px, top + row);
        }
      });
      pen += glyph.advance;
      if (pen >= clipRight) break;
    }
  }

  /** Encodes the image as a grayscale PNG at bit depth 1. */
  png(): Buffer {
    const raw = Buffer.alloc((this.rowBytes + 1) * this.height); // each row starts with filter byte 0
    for (let y = 0; y < this.height; y++) {
      raw.set(this.bits.subarray(y * this.rowBytes, (y + 1) * this.rowBytes), y * (this.rowBytes + 1) + 1);
    }
    const header = Buffer.alloc(13);
    header.writeUInt32BE(this.width, 0);
    header.writeUInt32BE(this.height, 4);
    header.set([1, 0, 0, 0, 0], 8); // bit depth 1, grayscale, deflate, no filter method, no interlace
    return Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      chunk('IHDR', header),
      chunk('IDAT', deflateSync(raw)),
      chunk('IEND', Buffer.alloc(0)),
    ]);
  }
}

function chunk(type: string, data: Buffer): Buffer {
  const typeAndData = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const out = Buffer.alloc(typeAndData.length + 8);
  out.writeUInt32BE(data.length, 0);
  typeAndData.copy(out, 4);
  out.writeUInt32BE(crc32(typeAndData), typeAndData.length + 4);
  return out;
}
