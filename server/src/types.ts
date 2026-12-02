export type Window = { usedPct: number; resetsAt?: string }; // resetsAt is ISO 8601

export type ProviderUsage = {
  provider: 'claude' | 'codex' | 'antigravity';
  key: string; // 'claude:work', 'codex:default', 'antigravity:<group>'
  name: string; // the row label on the device
  ok: boolean;
  error?: string;
  fetchedAt: string;
  windows: Record<string, Window>; // session, weekly
};

/** One labeled figure in a source's curated summary, such as "Weekly (all models)" and "61% · resets Mon". */
export type Fact = { label: string; value: string };

/** What a source read beyond its device readings: a curated summary and the usage-bearing raw payload. */
export type Capture = { summary: Fact[]; raw: Record<string, unknown> };
