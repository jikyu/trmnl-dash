import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSummary } from '../src/summary.ts';
import type { ProviderUsage, Window } from '../src/types.ts';

// Local time, so the expected strings hold in any time zone.
const NOW = new Date(2026, 10, 26, 18, 40);
const at = (day: number, hour: number, minute = 0) => new Date(2026, 10, day, hour, minute).toISOString();

function reading(key: string, name: string, windows: Record<string, Window>, ok = true): ProviderUsage {
  return { provider: key.split(':')[0] as ProviderUsage['provider'], key, name, ok, fetchedAt: NOW.toISOString(), windows };
}

function spendReading(key: string, name: string, usd: number): ProviderUsage {
  return { ...reading(key, name, {}), spend: { usd } };
}

const SAMPLE_READINGS: ProviderUsage[] = [
  reading('claude:work', 'Claude work', { weekly: { usedPct: 61, resetsAt: at(30, 9) } }),
  reading('codex', 'Codex', { session: { usedPct: 10, resetsAt: at(26, 21, 15) }, weekly: { usedPct: 33, resetsAt: at(27, 21) } }),
  reading('antigravity:gemini-models', 'Agi Gemini', {
    session: { usedPct: 5, resetsAt: at(26, 19, 10) },
    weekly: { usedPct: 18, resetsAt: at(29, 8) },
  }),
  reading('antigravity:claude-and-gpt-models', 'Agi Other', {
    session: { usedPct: 0 },
    weekly: { usedPct: 0 },
  }),
  spendReading('anthropic-api:default', 'Anthropic', 42.1),
  spendReading('openai-api:default', 'OpenAI', 18.4),
];

test('the sample readings give the rows and title time the screen shows', () => {
  const summary = buildSummary(SAMPLE_READINGS, NOW);
  assert.equal(summary.updated, 'Nov 26 18:40');
  assert.deepEqual(summary.providers, [
    { name: 'Claude work', weekly: 61, weekly_reset: 'Mon' },
    { name: 'Codex', session: 10, session_reset: '21:15', weekly: 33, weekly_reset: 'Fri' },
    { name: 'Agi Gemini', session: 5, session_reset: '19:10', weekly: 18, weekly_reset: 'Sun' },
    { name: 'Agi Other', session: 0, session_reset: '', weekly: 0, weekly_reset: '' },
    { name: 'Anthropic', spend: '$42.10' },
    { name: 'OpenAI', spend: '$18.40' },
  ]);
});

test('a window whose reset has passed shows 0 with no reset time', () => {
  const r = reading('claude:default', 'Claude', { weekly: { usedPct: 80, resetsAt: at(26, 18, 35) } });
  const [row] = buildSummary([r], NOW).providers;
  assert.deepEqual(row, { name: 'Claude', weekly: 0, weekly_reset: '' });
});

test('seven readings keep the first six rows in source order', () => {
  const seven = [...SAMPLE_READINGS, spendReading('openai-api:work', 'OpenAI work', 1)];
  const names = buildSummary(seven, NOW).providers.map((p) => p.name);
  assert.deepEqual(names, SAMPLE_READINGS.map((r) => r.name));
});

test('a spend row carries dollars to two decimals and no window keys', () => {
  const [row, zero] = buildSummary([spendReading('anthropic-api:default', 'Anthropic', 1234.5), spendReading('openai-api:default', 'OpenAI', 0)], NOW)
    .providers;
  assert.deepEqual(row, { name: 'Anthropic', spend: '$1234.50' });
  assert.deepEqual(zero, { name: 'OpenAI', spend: '$0.00' });
});

test('a missing window leaves its keys out', () => {
  const [row] = buildSummary([reading('codex', 'Codex', { weekly: { usedPct: 77, resetsAt: at(27, 21) } })], NOW)
    .providers;
  assert.deepEqual(row, { name: 'Codex', weekly: 77, weekly_reset: 'Fri' });
  assert.equal('session' in row, false);
});

test('resets within 24 hours show HH:mm and later ones a short weekday', () => {
  const r = reading('codex', 'Codex', { session: { usedPct: 1, resetsAt: at(26, 21, 40) }, weekly: { usedPct: 1, resetsAt: at(29, 21, 40) } });
  const [row] = buildSummary([r], NOW).providers;
  assert.equal(row.session_reset, '21:40');
  assert.equal(row.weekly_reset, 'Sun');
  const tomorrow = reading('codex', 'Codex', { session: { usedPct: 1, resetsAt: at(27, 8, 5) } });
  assert.equal(buildSummary([tomorrow], NOW).providers[0].session_reset, '08:05');
});

test('percentages round to whole numbers and stop at 100', () => {
  const r = reading('codex', 'Codex', { session: { usedPct: 61.6 }, weekly: { usedPct: 104 } });
  const [row] = buildSummary([r], NOW).providers;
  assert.equal(row.session, 62);
  assert.equal(row.weekly, 100);
});

test('a failed reading still contributes its last values', () => {
  const r = { ...reading('codex', 'Codex', { weekly: { usedPct: 10 } }, false), error: 'boom' };
  assert.equal(buildSummary([r], NOW).providers[0].weekly, 10);
});

test('the providers key ignores the updated time', () => {
  const a = buildSummary(SAMPLE_READINGS, NOW);
  const b = buildSummary(SAMPLE_READINGS, new Date(NOW.getTime() + 60_000));
  assert.notEqual(a.updated, b.updated);
  assert.equal(a.providersKey, b.providersKey);
});
