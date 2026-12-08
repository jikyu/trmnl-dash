import type { DeviceScreen } from './device-screen.ts';
import type { SourceRegistry } from './sources/index.ts';

/** How often every enabled source is read, from the start of one tick to the start of the next. */
export const TICK_MS = 60_000;

type Deps = { registry: SourceRegistry; screen: DeviceScreen; now: () => Date };

export class Scheduler {
  private running?: Promise<void>;

  constructor(private readonly deps: Deps) {}

  tick(): Promise<void> {
    this.running ??= this.run().finally(() => {
      this.running = undefined;
    });
    return this.running;
  }

  private async run(): Promise<void> {
    const { registry, screen, now } = this.deps;
    await registry.refreshEnabled();
    const readings = registry.enabledReadings();
    // After a restart whose first reads all failed, drawing no rows would blank the device. With no
    // enabled source at all, the empty rows are the truth, so the device clears.
    const noSources = !registry.statuses().some((s) => s.enabled);
    if (readings.length > 0 || noSources) screen.update(readings, now());
  }

  start(): void {
    const loop = async () => {
      const started = Date.now();
      try {
        await this.tick();
      } catch (err) {
        console.error('Scheduler tick failed:', err instanceof Error ? err.message : err);
      }
      setTimeout(loop, Math.max(0, started + TICK_MS - Date.now()));
    };
    void loop();
  }
}
