import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { codexSource } from '../src/sources/codex.ts';
import { tempDir } from './helpers.ts';

const fixtures = fileURLToPath(new URL('./fixtures/codex/', import.meta.url));
const instance = { id: 'codex:work', provider: 'codex', label: 'Codex work', configDir: '/Users/me/.codex-work' } as const;
const fake = (mode: string, result = join(fixtures, 'rate-limits-weekly.json')) => ['node', join(fixtures, 'fake-app-server.mjs'), mode, result];

function resultWith(primary: object | null, secondary: object | null): string {
  const recorded = JSON.parse(readFileSync(join(fixtures, 'rate-limits-weekly.json'), 'utf8'));
  recorded.rateLimits.primary = primary;
  recorded.rateLimits.secondary = secondary;
  const file = join(tempDir(), 'result.json');
  writeFileSync(file, JSON.stringify(recorded));
  return file;
}

test('the recorded weekly-only response maps to a weekly window', async () => {
  const readings = (await codexSource(instance, { command: fake('ok') }).read()).readings;
  assert.deepEqual(readings, [
    { provider: 'codex', key: 'codex:work', name: 'Codex work', windows: { weekly: { usedPct: 77, resetsAt: '2026-11-28T00:49:19.000Z' } } },
  ]);
});

test('300- and 10080-minute windows map to session and weekly in either order', async () => {
  const session = { usedPercent: 12, windowDurationMins: 300, resetsAt: 1795700000 };
  const weekly = { usedPercent: 40, windowDurationMins: 10080, resetsAt: 1796000000 };
  for (const [primary, secondary] of [[session, weekly], [weekly, session]]) {
    const [reading] = (await codexSource(instance, { command: fake('ok', resultWith(primary, secondary)) }).read()).readings;
    assert.deepEqual(reading.windows, {
      session: { usedPct: 12, resetsAt: new Date(1795700000 * 1000).toISOString() },
      weekly: { usedPct: 40, resetsAt: new Date(1796000000 * 1000).toISOString() },
    });
  }
});

test('a -32600 error fails the read with its message, and the source carries the codex login hint', async () => {
  const source = codexSource(instance, { command: fake('error-32600') });
  await assert.rejects(source.read(), /authentication required/);
  assert.match(source.fixHint, /CODEX_HOME=\/Users\/me\/.codex-work codex login/);
});

test('the app-server runs with CODEX_HOME set to the instance config dir', async () => {
  await assert.rejects(codexSource(instance, { command: fake('echo-home') }).read(), /CODEX_HOME=\/Users\/me\/.codex-work$/);
});

test('a process that exits before answering fails the read', async () => {
  await assert.rejects(codexSource(instance, { command: fake('exit-early') }).read(), /exited before answering/);
});

test('a read past the timeout kills the process and fails', async () => {
  const started = Date.now();
  await assert.rejects(codexSource(instance, { command: fake('hang'), timeoutMs: 300 }).read(), /did not answer/);
  assert.ok(Date.now() - started < 2000);
});

test('a missing codex binary fails the read', async () => {
  await assert.rejects(codexSource(instance, { command: ['trmnl-dash-no-such-codex', 'app-server'] }).read(), /not found|ENOENT/);
});

test('one process reads rate limits, the account and token activity, and sends no other method', async (t) => {
  const log = join(tempDir(), 'methods.log');
  process.env.FAKE_CODEX_LOG = log;
  t.after(() => delete process.env.FAKE_CODEX_LOG);
  const { readings, capture } = await codexSource(instance, { command: fake('ok', join(fixtures, 'rate-limits-buckets.json')) }).read();
  assert.deepEqual(readings[0].windows, { weekly: { usedPct: 77, resetsAt: '2026-11-28T00:49:19.000Z' } });
  assert.deepEqual(readFileSync(log, 'utf8').trim().split('\n'), [
    'initialize',
    'initialized',
    'account/rateLimits/read',
    'account/read',
    'account/usage/read',
  ]);
  const facts = Object.fromEntries(capture.summary.map((f) => [f.label, f.value]));
  assert.equal(facts.Plan, 'pro');
  assert.match(facts['codex weekly'], /^77% used · resets /);
  assert.match(facts['Other models 5-hour'], /^5% used · resets /);
  assert.match(facts['Other models weekly'], /^20% used · resets /);
  assert.equal(facts.Credits, '42 credits');
  assert.equal(facts['Monthly credit limit'], '120 of 500 credits used');
  assert.equal(facts['Reset credits available'], '2');
  assert.equal(facts['Lifetime tokens'], '123,456,789');
  assert.equal((capture.raw.account as { account: { email: string } }).account.email, 'me@example.com');
  assert.equal((capture.raw.usage as { summary: { lifetimeTokens: number } }).summary.lifetimeTokens, 123456789);
});

test('unlimited credits read as Unlimited', async () => {
  const recorded = JSON.parse(readFileSync(join(fixtures, 'rate-limits-weekly.json'), 'utf8'));
  recorded.rateLimits.credits = { hasCredits: true, unlimited: true, balance: null };
  const file = join(tempDir(), 'result.json');
  writeFileSync(file, JSON.stringify(recorded));
  const { capture } = await codexSource(instance, { command: fake('ok', file) }).read();
  assert.equal(capture.summary.find((f) => f.label === 'Credits')?.value, 'Unlimited');
});

test('a failed token-usage read still gives the reading and records the error', async () => {
  const { readings, capture } = await codexSource(instance, { command: fake('usage-error') }).read();
  assert.equal(readings[0].windows.weekly.usedPct, 77);
  assert.equal(capture.summary.find((f) => f.label === 'Token activity')?.value, 'unavailable: token usage needs ChatGPT sign-in');
  assert.deepEqual(capture.raw.usage, { error: 'token usage needs ChatGPT sign-in' });
});

test('a process that answers only the rate-limit read settles with the reading when the timeout fires', async () => {
  const started = Date.now();
  const { readings, capture } = await codexSource(instance, { command: fake('rate-limits-only'), timeoutMs: 500 }).read();
  assert.ok(Date.now() - started < 2000);
  assert.equal(readings[0].windows.weekly.usedPct, 77);
  assert.deepEqual(capture.raw.account, { error: 'timed out' });
  assert.deepEqual(capture.raw.usage, { error: 'timed out' });
});

test('the recorded token-usage result keeps its counts through redaction', async () => {
  const { redact } = await import('../src/capture.ts');
  const usage = JSON.parse(readFileSync(join(fixtures, 'usage.json'), 'utf8'));
  assert.deepEqual(redact(usage), usage);
});
