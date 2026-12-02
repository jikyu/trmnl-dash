import type { ConfigStore } from '../config.ts';
import { redact } from '../capture.ts';
import type { Capture, Fact, ProviderUsage } from '../types.ts';
import type { Keychain } from '../keychain.ts';
import type { ApiOrgInstance, Instance, Instances, Provider } from '../instances.ts';
import { antigravitySource } from './antigravity.ts';
import { claudeSource } from './claude.ts';
import { codexSource } from './codex.ts';

export type Reading = Omit<ProviderUsage, 'ok' | 'error' | 'fetchedAt'>;

/** One read: the device readings plus everything else the source captured for the debug view. */
export type SourceRead = { readings: Reading[]; capture: Capture };

export type Source = {
  /** The instance id: 'claude:<slug>', 'codex:<slug>' or 'antigravity' */
  id: string;
  provider: Provider;
  label: string;
  configDir?: string;
  fixHint: string;
  read: () => Promise<SourceRead>;
};

export type SourceStatus = {
  id: string;
  provider: Provider;
  label: string;
  configDir?: string;
  enabled: boolean;
  ok: boolean;
  error?: string;
  checkedAt?: string;
  fixHint: string;
  readings: ProviderUsage[];
};

export type DebugSource = {
  id: string;
  provider: Provider;
  label: string;
  enabled: boolean;
  ok: boolean;
  error?: string;
  checkedAt?: string;
  capturedAt?: string;
  summary: Fact[];
  raw: Record<string, unknown> | null;
};

type State = {
  readings: ProviderUsage[];
  ok: boolean;
  error?: string;
  checkedAt?: string;
  capture?: Capture;
  capturedAt?: string;
};

/** Holds each source's last good readings and capture. A failed read keeps them and marks them ok: false. */
export class SourceRegistry {
  private readonly state = new Map<string, State>();

  constructor(
    private readonly listSources: () => Source[],
    private readonly config: ConfigStore,
    private readonly now: () => Date = () => new Date(),
  ) {}

  find(id: string): Source | undefined {
    return this.listSources().find((s) => s.id === id);
  }

  async refresh(source: Source): Promise<void> {
    const checkedAt = this.now().toISOString();
    try {
      const { readings, capture } = await source.read();
      this.state.set(source.id, {
        ok: true,
        checkedAt,
        readings: readings.map((r) => ({ ...r, ok: true, fetchedAt: checkedAt })),
        capture: { summary: capture.summary, raw: redact(capture.raw) as Record<string, unknown> },
        capturedAt: checkedAt,
      });
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      const previous = this.state.get(source.id);
      this.state.set(source.id, {
        ok: false,
        error,
        checkedAt,
        readings: (previous?.readings ?? []).map((r) => ({ ...r, ok: false, error })),
        capture: previous?.capture,
        capturedAt: previous?.capturedAt,
      });
    }
  }

  /** Drops a removed source's readings, so a source added later under the same id starts empty. */
  forget(id: string): void {
    this.state.delete(id);
  }

  /** Reads the enabled sources one at a time, so CLI processes never pile up. */
  async refreshEnabled(): Promise<void> {
    for (const source of this.listSources()) {
      if (this.config.isSourceEnabled(source.id)) await this.refresh(source);
    }
  }

  status(source: Source): SourceStatus {
    const state = this.state.get(source.id);
    return {
      id: source.id,
      provider: source.provider,
      label: source.label,
      configDir: source.configDir,
      enabled: this.config.isSourceEnabled(source.id),
      ok: state?.ok ?? false,
      error: state?.error,
      checkedAt: state?.checkedAt,
      fixHint: source.fixHint,
      readings: state?.readings ?? [],
    };
  }

  /** Every source's last capture, for the dashboard's debug view. */
  debug(): DebugSource[] {
    return this.listSources().map((s) => {
      const state = this.state.get(s.id);
      return {
        id: s.id,
        provider: s.provider,
        label: s.label,
        enabled: this.config.isSourceEnabled(s.id),
        ok: state?.ok ?? false,
        error: state?.error,
        checkedAt: state?.checkedAt,
        capturedAt: state?.capturedAt,
        summary: state?.capture?.summary ?? [],
        raw: state?.capture?.raw ?? null,
      };
    });
  }

  statuses(): SourceStatus[] {
    return this.listSources().map((s) => this.status(s));
  }

  enabledReadings(): ProviderUsage[] {
    return this.listSources()
      .filter((s) => this.config.isSourceEnabled(s.id))
      .flatMap((s) => this.state.get(s.id)?.readings ?? []);
  }
}

function apiOrgSource(instance: ApiOrgInstance): Source {
  return {
    id: instance.id,
    provider: instance.provider,
    label: instance.label,
    fixHint: '',
    read: async () => {
      throw new Error(`Reading ${instance.label} spend is not built yet`);
    },
  };
}

function sourceFor(instance: Instance): Source {
  switch (instance.provider) {
    case 'claude':
      return claudeSource(instance);
    case 'codex':
      return codexSource(instance);
    case 'antigravity':
      return antigravitySource();
    case 'anthropic-api':
    case 'openai-api':
      return apiOrgSource(instance);
  }
}

/** One source per instance the person added, in device row order. API org sources read their key from the Keychain. */
export function instanceSources(instances: Instances, _keychain: Keychain): Source[] {
  return instances.list().map(sourceFor);
}
