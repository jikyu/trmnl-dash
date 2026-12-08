import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTestApp, fakeSource, weeklyReading } from './app-fixture.ts';
import type { Reading } from '../src/sources/index.ts';
import { call } from './helpers.ts';

test('a reader that throws keeps the previous reading with ok false and the error', async () => {
  const next: { value: Reading[] | Error } = { value: [weeklyReading('codex', 10, 'Codex')] };
  const { app, scheduler, screen } = createTestApp([fakeSource('codex', next)]);
  await scheduler.tick();
  next.value = new Error('codex app-server exited');
  await scheduler.tick();
  const [source] = await (await call(app, 'GET', '/api/sources')).json();
  assert.equal(source.ok, false);
  assert.equal(source.error, 'codex app-server exited');
  assert.equal(source.fixHint, 'fix codex');
  assert.equal(source.readings[0].ok, false);
  assert.equal(source.readings[0].error, 'codex app-server exited');
  assert.equal(source.readings[0].windows.weekly.usedPct, 10);
  assert.equal(screen.current!.rows[0].weekly, 10);
});

test('a reader that returned two readings and then throws keeps both with ok false', async () => {
  const next: { value: Reading[] | Error } = {
    value: [weeklyReading('antigravity:a', 1, 'A'), weeklyReading('antigravity:b', 2, 'B')],
  };
  const { app } = createTestApp([fakeSource('antigravity', next)]);
  await call(app, 'POST', '/api/sources/antigravity/test');
  next.value = new Error('agy failed');
  const res = await call(app, 'POST', '/api/sources/antigravity/test');
  const source = await res.json();
  assert.deepEqual(source.readings.map((r: { ok: boolean; windows: { weekly: { usedPct: number } } }) => [r.ok, r.windows.weekly.usedPct]), [[false, 1], [false, 2]]);
});

test('a disabled source is not read and is left off the screen', async () => {
  const calls = { count: 0 };
  const { app, scheduler, config, screen } = createTestApp([
    fakeSource('codex', { value: [weeklyReading('codex', 10, 'Codex')] }, calls),
    fakeSource('antigravity', { value: [weeklyReading('antigravity:a', 5, 'A')] }),
  ]);
  const put = await call(app, 'PUT', '/api/sources/codex', { enabled: false });
  assert.equal(put.status, 200);
  assert.equal(config.isSourceEnabled('codex'), false);
  await scheduler.tick();
  assert.equal(calls.count, 0);
  assert.deepEqual(screen.current!.rows.map((r) => r.name), ['A']);
  const sources = await (await call(app, 'GET', '/api/sources')).json();
  assert.equal(sources.find((s: { id: string }) => s.id === 'codex').enabled, false);
});

test('unknown sources and malformed switches get 404 and 400', async () => {
  const { app } = createTestApp([fakeSource('codex', { value: [] })]);
  assert.equal((await call(app, 'PUT', '/api/sources/nope', { enabled: false })).status, 404);
  assert.equal((await call(app, 'POST', '/api/sources/nope/test')).status, 404);
  assert.equal((await call(app, 'PUT', '/api/sources/codex', { enabled: 'no' })).status, 400);
});

test('a read stores its redacted capture, and a failed read keeps it with the failure', async () => {
  const capture = { summary: [{ label: 'Plan', value: 'pro' }], raw: { planType: 'pro', session_id: 's-1', email: 'me@example.com' } };
  const next: { value: Reading[] | Error; capture?: typeof capture } = { value: [weeklyReading('codex', 10, 'Codex')], capture };
  const { app, setTime } = createTestApp([fakeSource('codex', next)]);
  await call(app, 'POST', '/api/sources/codex/test');
  setTime(18, 10);
  next.value = new Error('codex app-server exited');
  await call(app, 'POST', '/api/sources/codex/test');
  const [debug] = await (await call(app, 'GET', '/api/debug')).json();
  assert.equal(debug.id, 'codex');
  assert.equal(debug.ok, false);
  assert.equal(debug.error, 'codex app-server exited');
  assert.deepEqual(debug.summary, [{ label: 'Plan', value: 'pro' }]);
  assert.deepEqual(debug.raw, { planType: 'pro', email: 'me@example.com' });
  assert.equal(debug.capturedAt, new Date(2026, 10, 26, 18, 0).toISOString());
  assert.equal(debug.checkedAt, new Date(2026, 10, 26, 18, 10).toISOString());
});

test('the debug route lists every source in order, including one never read', async () => {
  const { app } = createTestApp([fakeSource('claude:work', { value: [] }), fakeSource('codex', { value: [] })]);
  await call(app, 'POST', '/api/sources/codex/test');
  const debug = await (await call(app, 'GET', '/api/debug')).json();
  assert.deepEqual(debug.map((d: { id: string }) => d.id), ['claude:work', 'codex']);
  assert.equal(debug[0].capturedAt, undefined);
  assert.deepEqual(debug[0].summary, []);
  assert.equal(debug[0].raw, null);
  assert.equal((await call(app, 'GET', '/api/debug', undefined, { host: 'evil.example:8787' })).status, 403);
});

test('account identity in a capture never reaches the device screen', async () => {
  const capture = { summary: [{ label: 'Workspace', value: 'Acme Inc' }], raw: { email: 'me@example.com', workspaceName: 'Acme Inc' } };
  const { app, scheduler, screen } = createTestApp([fakeSource('codex', { value: [weeklyReading('codex', 10, 'Codex')], capture })]);
  await scheduler.tick();
  const debug = JSON.stringify(await (await call(app, 'GET', '/api/debug')).json());
  assert.match(debug, /me@example\.com/);
  assert.equal(screen.current!.rows[0].name, 'Codex');
  assert.doesNotMatch(JSON.stringify(screen.current!.rows), /me@example\.com|Acme/);
});
