import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DeviceScreen } from '../src/device-screen.ts';
import type { ProviderUsage } from '../src/types.ts';

const NOW = new Date(2026, 10, 26, 18, 0);
const reading = (usedPct: number): ProviderUsage => ({
  provider: 'codex',
  key: 'codex',
  name: 'Codex',
  ok: true,
  fetchedAt: NOW.toISOString(),
  windows: { weekly: { usedPct } },
});

test('an image is named by a fixed prefix and its hash, and equal rows keep that name', () => {
  const screen = new DeviceScreen();
  screen.update([reading(41)], NOW);
  const { name, png } = screen.current!;
  assert.match(name, /^trmnl-dash-v1-[0-9a-f]{16}$/);
  assert.ok(name.length <= 31);
  assert.deepEqual(screen.image(name), png);
  screen.update([reading(41)], new Date(NOW.getTime() + 60_000));
  assert.equal(screen.current!.name, name);
});

test('a new image keeps the one it replaced available, and only that one', () => {
  const screen = new DeviceScreen();
  screen.update([reading(1)], NOW);
  const first = screen.current!.name;
  screen.update([reading(2)], NOW);
  const second = screen.current!.name;
  screen.update([reading(3)], NOW);
  assert.ok(screen.image(screen.current!.name));
  assert.ok(screen.image(second));
  assert.equal(screen.image(first), undefined);
});
