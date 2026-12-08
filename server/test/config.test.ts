import { test } from 'node:test';
import assert from 'node:assert/strict';
import { statSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ConfigStore } from '../src/config.ts';
import { tempDir } from './helpers.ts';

test('a missing config.json turns every source on', () => {
  const store = new ConfigStore(tempDir());
  assert.deepEqual(store.get(), { sources: {} });
  assert.equal(store.isSourceEnabled('codex'), true);
  assert.equal(store.isSourceEnabled('claude:work'), true);
});

test('saved settings are written with mode 0600 and read back', () => {
  const dir = tempDir();
  new ConfigStore(dir).update({ sources: { codex: false } });
  const file = join(dir, 'config.json');
  assert.equal(statSync(file).mode & 0o777, 0o600);
  assert.equal(new ConfigStore(dir).isSourceEnabled('codex'), false);
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), { sources: { codex: false } });
});

test('a config.json with keys other than sources loses them on load and stays 0600', () => {
  const dir = tempDir();
  const file = join(dir, 'config.json');
  writeFileSync(file, JSON.stringify({ oldSecret: 'https://example.com/x', oldNumber: 10, sources: { codex: false } }), { mode: 0o600 });
  const store = new ConfigStore(dir);
  assert.equal(store.isSourceEnabled('codex'), false);
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), { sources: { codex: false } });
  assert.equal(statSync(file).mode & 0o777, 0o600);
});
