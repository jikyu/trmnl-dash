import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { antigravitySource } from '../src/sources/antigravity.ts';
import { SourceRegistry } from '../src/sources/index.ts';
import { ConfigStore } from '../src/config.ts';
import type { RunProcess, RunResult } from '../src/process.ts';
import { tempDir } from './helpers.ts';

const recorded = readFileSync(new URL('./fixtures/antigravity/usage.tsv', import.meta.url), 'utf8');
const usageJson = readFileSync(new URL('./fixtures/antigravity/usage.json', import.meta.url), 'utf8');
const creditsJson = readFileSync(new URL('./fixtures/antigravity/credits.json', import.meta.url), 'utf8');
const credits: RunResult = { code: 0, stdout: creditsJson, stderr: '' };

/** `agy -p /usage --output-format json` wraps the text report in an envelope. */
const envelope = (report: string, status = 'SUCCESS') =>
  JSON.stringify({ status, response: report, command: { name: 'usage', data: { groups: [] } } });
const usage = (report: string): RunResult => ({ code: 0, stdout: envelope(report), stderr: '' });

function runner(results: RunResult[], calls: { command: string; args: string[]; timeoutMs: number }[] = []): RunProcess {
  return async (command, args, { timeoutMs }) => {
    calls.push({ command, args, timeoutMs });
    return results.shift()!;
  };
}

test('the recorded report gives one reading per model group', async () => {
  const calls: { command: string; args: string[]; timeoutMs: number }[] = [];
  const readings = (await antigravitySource({ run: runner([{ code: 0, stdout: usageJson, stderr: '' }, credits], calls) }).read()).readings;
  assert.deepEqual(readings, [
    {
      provider: 'antigravity',
      key: 'antigravity:gemini-models',
      name: 'Agi Gemini',
      windows: { weekly: { usedPct: 0 }, session: { usedPct: 0 } },
    },
    {
      provider: 'antigravity',
      key: 'antigravity:claude-and-gpt-models',
      name: 'Agi Other',
      windows: { weekly: { usedPct: 0 }, session: { usedPct: 0 } },
    },
  ]);
  assert.deepEqual(calls, [
    { command: 'agy', args: ['-p', '/usage', '--output-format', 'json'], timeoutMs: 90_000 },
    { command: 'agy', args: ['-p', '/credits', '--output-format', 'json'], timeoutMs: 90_000 },
  ]);
  // The JSON envelope's report gives the same readings as the recorded text report.
  const fromText = (await antigravitySource({ run: runner([usage(recorded), credits]) }).read()).readings;
  assert.deepEqual(readings, fromText);
});

test('an untouched window has no reset, because agy reports one that moves with every run', async () => {
  const run = (time: string) => runner([usage(`Gemini Models\tFive Hour Limit Remaining\t100%\t${time}\n`), credits]);
  const [a] = (await antigravitySource({ run: run('2026-11-26T12:59:02Z') }).read()).readings;
  const [b] = (await antigravitySource({ run: run('2026-11-26T13:16:07Z') }).read()).readings;
  assert.deepEqual(a.windows, { session: { usedPct: 0 } });
  assert.deepEqual(a, b);
});

test('used percentage is 100 minus the remaining percentage, and unknown labels are skipped', async () => {
  const stdout = 'Gemini Models\tFive Hour Limit Remaining\t62.5%\t2026-11-26T12:59:02Z\nGemini Models\tDaily Something\t10%\t2026-11-26T12:59:02Z\n';
  const [reading] = (await antigravitySource({ run: runner([usage(stdout), credits]) }).read()).readings;
  assert.deepEqual(reading.windows, { session: { usedPct: 37.5, resetsAt: '2026-11-26T12:59:02.000Z' } });
});

test('a failed run keeps every group with ok false', async () => {
  const source = antigravitySource({ run: runner([usage(recorded), credits, { code: 1, stdout: '', stderr: '' }]) });
  const registry = new SourceRegistry(() => [source], new ConfigStore(tempDir()));
  await registry.refreshEnabled();
  await registry.refreshEnabled();
  assert.deepEqual(registry.enabledReadings().map((r) => [r.key, r.ok]), [
    ['antigravity:gemini-models', false],
    ['antigravity:claude-and-gpt-models', false],
  ]);
});

test('a non-zero exit, empty output or an auth error fails the read', async () => {
  const failures: RunResult[] = [
    { code: 2, stdout: envelope(recorded), stderr: '' },
    { code: 0, stdout: '', stderr: '' },
    { code: 0, stdout: 'Usage report unavailable\n', stderr: '' },
    { code: 0, stdout: envelope(recorded, 'ERROR'), stderr: '' },
    usage('Usage report unavailable\n'),
  ];
  for (const result of failures) await assert.rejects(antigravitySource({ run: runner([result]) }).read());
  const auth = antigravitySource({ run: runner([{ code: 1, stdout: '', stderr: 'Error: not authenticated. Please sign in.\nmore' }]) });
  await assert.rejects(auth.read(), /not authenticated/);
  assert.match(auth.fixHint, /Run `agy` once to sign in/);
});

test('the capture holds every group\'s buckets and the AI-credit balance', async () => {
  const data = {
    groups: [
      {
        name: 'Gemini Models',
        buckets: [
          { id: 'gemini-weekly', window: 'weekly', remaining_fraction: 0.75, reset_time: '2026-12-08T07:27:21Z' },
          { id: 'gemini-5h', window: '5h', remaining_fraction: 1, reset_time: '2026-12-02T18:00:00Z' },
        ],
      },
    ],
  };
  const stdout = JSON.stringify({ status: 'SUCCESS', response: recorded, command: { name: 'usage', data } });
  const { capture } = await antigravitySource({ run: runner([{ code: 0, stdout, stderr: '' }, credits]) }).read();
  assert.deepEqual(capture.raw.usage, data);
  assert.deepEqual(capture.raw.credits, { remaining_credits: 250, upgrade_uri: 'https://antigravity.google/g1-upgrade' });
  const facts = Object.fromEntries(capture.summary.map((f) => [f.label, f.value]));
  assert.match(facts['Gemini Models weekly'], /^25% used · resets /);
  assert.equal(facts['Gemini Models 5-hour'], '0% used');
  assert.equal(facts['AI credits'], '250');
});

test('a failed /credits run still gives the readings and records why', async () => {
  const { readings, capture } = await antigravitySource({ run: runner([usage(recorded), { code: 1, stdout: '', stderr: 'boom' }]) }).read();
  assert.equal(readings.length, 2);
  assert.equal(capture.summary.find((f) => f.label === 'AI credits')?.value, 'unavailable: boom');
  assert.deepEqual(capture.raw.credits, { error: 'boom' });
});
