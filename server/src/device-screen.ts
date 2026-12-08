import { createHash } from 'node:crypto';
import { drawScreen } from './screen.ts';
import { buildSummary, type Row } from './summary.ts';
import type { ProviderUsage } from './types.ts';

/**
 * Every name shares its first 13 characters, so the device deletes its stored copy of the previous
 * screen when it stores a new one. Names stay under the device's 31-character limit.
 */
const NAME_PREFIX = 'trmnl-dash-v1-';

export type ScreenImage = { name: string; png: Buffer; rows: Row[]; updated: string };

/** The image the device is shown. It is redrawn only when the rows change, so its title time is when they did. */
export class DeviceScreen {
  current?: ScreenImage;
  private previous?: ScreenImage;
  private key?: string;

  update(readings: ProviderUsage[], now: Date): void {
    const { providers, updated, providersKey } = buildSummary(readings, now);
    if (this.current && providersKey === this.key) return;
    const png = drawScreen(providers, updated);
    const name = NAME_PREFIX + createHash('sha256').update(png).digest('hex').slice(0, 16);
    this.previous = this.current;
    this.current = { name, png, rows: providers, updated };
    this.key = providersKey;
  }

  /**
   * The current or the previous image by name. The previous one stays available because the device fetches
   * an image after its check-in, and the screen can change in between.
   */
  image(name: string): Buffer | undefined {
    return [this.current, this.previous].find((image) => image?.name === name)?.png;
  }
}
