import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTestApp, fakeSource, weeklyReading } from './app-fixture.ts';
import type { Reading } from '../src/sources/index.ts';

function setup(initial = 41) {
  const next: { value: Reading[] | Error } = { value: [weeklyReading('codex', initial, 'Codex')] };
  return { ...createTestApp([fakeSource('codex', next)]), next };
}

test('two ticks with equal readings keep one image and the first title time', async () => {
  const { scheduler, screen, setTime } = setup();
  setTime(18, 0);
  await scheduler.tick();
  const first = screen.current!;
  setTime(18, 10);
  await scheduler.tick();
  assert.equal(screen.current!.name, first.name);
  assert.equal(screen.current!.updated, 'Nov 26 18:00');
});

test('a changed percent draws a new image with the time it changed', async () => {
  const { scheduler, screen, setTime, next } = setup(41);
  setTime(18, 0);
  await scheduler.tick();
  const first = screen.current!.name;
  next.value = [weeklyReading('codex', 43, 'Codex')];
  setTime(18, 1);
  await scheduler.tick();
  assert.notEqual(screen.current!.name, first);
  assert.equal(screen.current!.updated, 'Nov 26 18:01');
  assert.equal(screen.current!.rows[0].weekly, 43);
});

test('a source whose read fails keeps its last good percent while the others move on', async () => {
  const codex: { value: Reading[] | Error } = { value: [weeklyReading('codex', 10, 'Codex')] };
  const claude: { value: Reading[] | Error } = { value: [weeklyReading('claude:work', 20, 'Claude')] };
  const { scheduler, screen } = createTestApp([fakeSource('codex', codex), fakeSource('claude:work', claude)]);
  await scheduler.tick();
  codex.value = new Error('codex app-server exited');
  claude.value = [weeklyReading('claude:work', 25, 'Claude')];
  await scheduler.tick();
  assert.deepEqual(
    screen.current!.rows.map((r) => [r.name, r.weekly]),
    [['Codex', 10], ['Claude', 25]],
  );
});

test('after a fresh start whose reads all fail, there is no image yet', async () => {
  const { scheduler, screen, next } = setup();
  next.value = new Error('claude timed out');
  await scheduler.tick();
  assert.equal(screen.current, undefined);
});

test('with no enabled source, a tick draws a screen with no rows', async () => {
  const { scheduler, screen, config } = setup();
  config.update({ sources: { codex: false } });
  await scheduler.tick();
  assert.deepEqual(screen.current!.rows, []);
});

test("a tick where only an API org's spend changed draws a new image", async () => {
  const spend = (usd: number) => [{ provider: 'openai-api' as const, key: 'openai-api:default', name: 'OpenAI', windows: {}, spend: { usd } }];
  const next: { value: Reading[] | Error } = { value: spend(18.4) };
  const { scheduler, screen } = createTestApp([fakeSource('openai-api:default', next)]);
  await scheduler.tick();
  const first = screen.current!.name;
  next.value = spend(19.1);
  await scheduler.tick();
  assert.notEqual(screen.current!.name, first);
  assert.equal(screen.current!.rows[0].spend, '$19.10');
});

test('each tick starts a minute after the one before started, or at once when it ran longer', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const durations = [20_000, 70_000, 0];
  const starts: number[] = [];
  const source = {
    ...fakeSource('codex', { value: [weeklyReading('codex', 1)] }),
    read: async () => {
      starts.push(Date.now());
      await new Promise((resolve) => setTimeout(resolve, durations.shift() ?? 0));
      return { readings: [weeklyReading('codex', 1)], capture: { summary: [], raw: {} } };
    },
  };
  const { scheduler } = createTestApp([source]);
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  const advance = async (ms: number) => {
    t.mock.timers.tick(ms);
    for (let i = 0; i < 10; i++) await settle();
  };
  scheduler.start();
  await settle();
  await advance(20_000); // the first read ends at 20 s
  await advance(39_999);
  assert.equal(starts.length, 1);
  await advance(1); // 60 s after the first tick started
  assert.equal(starts.length, 2);
  await advance(70_000); // the second read ran 70 s, so the third is due as it ends
  await advance(0);
  assert.equal(starts.length, 3);
  assert.deepEqual(starts.map((s) => s - starts[0]), [0, 60_000, 130_000]);
});
