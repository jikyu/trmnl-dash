export type Window = { usedPct: number; resetsAt?: string }; // resetsAt is ISO 8601

/** Month-to-date API spend. `asOf` is how current the provider says its data is, when it says. */
export type Spend = { usd: number; asOf?: string };

export type ProviderUsage = {
  provider: 'claude' | 'codex' | 'antigravity' | 'anthropic-api' | 'openai-api';
  key: string; // 'claude:work', 'codex:default', 'antigravity:<group>'
  name: string; // the row label on the device
  ok: boolean;
  error?: string;
  fetchedAt: string;
  windows: Record<string, Window>; // session, weekly
  spend?: Spend; // API orgs only
};

/** One labeled figure in a source's curated summary, such as "Weekly (all models)" and "61% · resets Mon". */
export type Fact = { label: string; value: string };

/** What a source read beyond its device readings: a curated summary and the usage-bearing raw payload. */
export type Capture = { summary: Fact[]; raw: Record<string, unknown> };
