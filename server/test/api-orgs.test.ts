import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createTestApp, fakeKeychain, fakeSource, weeklyReading } from './app-fixture.ts';
import { call } from './helpers.ts';
import { slugFromLabel, type Instances } from '../src/instances.ts';
import type { Source } from '../src/sources/index.ts';

const KEY = 'sk-ant-admin01-SECRETVALUE_123';

/** Every listed instance reads as a fake source, so these tests cover the routes and the Keychain only. */
function setup() {
  const kc = fakeKeychain();
  const reads = { count: 0 };
  const t = createTestApp(
    (instances: Instances) =>
      instances.list().map((i): Source => ({ ...fakeSource(i.id, { value: [weeklyReading(i.id, 1, i.label)] }, reads), provider: i.provider, label: i.label })),
    { keychain: kc.keychain },
  );
  return { ...t, kc, reads, file: join(t.dataDir, 'instances.json') };
}

/** Everything the server wrote under its data dir, as one string. */
const dataDirText = (dir: string) => readdirSync(dir).map((f) => readFileSync(join(dir, f), 'utf8')).join('\n');

test('API org ids drop a leading provider word and "api"', () => {
  assert.equal(slugFromLabel('anthropic-api', 'Anthropic API'), 'default');
  assert.equal(slugFromLabel('anthropic-api', 'Anthropic work'), 'work');
  assert.equal(slugFromLabel('openai-api', 'OpenAI work'), 'work');
  assert.equal(slugFromLabel('openai-api', 'OpenAI'), 'default');
});

test('adding an API org writes the Keychain item before instances.json, reads it once and reports the key', async () => {
  const { app, kc, file, dataDir } = setup();
  let fileExistedAtSet: boolean | undefined;
  const set = kc.keychain.set;
  kc.keychain.set = async (account, key) => {
    fileExistedAtSet = existsSync(file);
    return set(account, key);
  };
  const res = await call(app, 'POST', '/api/sources', { provider: 'anthropic-api', label: 'Anthropic API', adminKey: KEY });
  assert.equal(res.status, 201);
  const status = await res.json();
  assert.equal(status.id, 'anthropic-api:default');
  assert.equal(status.hasKey, true);
  assert.equal(status.ok, true);
  assert.equal(fileExistedAtSet, false);
  assert.equal(kc.items.get('anthropic-api:default'), KEY);
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), [{ id: 'anthropic-api:default', provider: 'anthropic-api', label: 'Anthropic API' }]);
  assert.doesNotMatch(JSON.stringify(status), /SECRETVALUE/);
  assert.doesNotMatch(dataDirText(dataDir), /SECRETVALUE/);
});

test('a missing or malformed key is refused with 400 before the Keychain is touched', async () => {
  const { app, kc } = setup();
  for (const adminKey of [undefined, '', 'has space', 'quote"d', 'new\nline']) {
    const res = await call(app, 'POST', '/api/sources', { provider: 'openai-api', label: 'OpenAI', adminKey });
    assert.equal(res.status, 400);
  }
  assert.deepEqual(kc.calls, []);
});

test('adding an org whose id is listed returns 409 and leaves its key alone', async () => {
  const { app, kc } = setup();
  await call(app, 'POST', '/api/sources', { provider: 'openai-api', label: 'OpenAI', adminKey: 'sk-admin-first' });
  const res = await call(app, 'POST', '/api/sources', { provider: 'openai-api', label: 'OpenAI', adminKey: 'sk-admin-second' });
  assert.equal(res.status, 409);
  assert.equal(kc.items.get('openai-api:default'), 'sk-admin-first');
});

test('a Keychain write failure returns 500 and lists nothing', async () => {
  const { app, kc, file } = setup();
  kc.fail.set = true;
  const res = await call(app, 'POST', '/api/sources', { provider: 'openai-api', label: 'OpenAI', adminKey: 'sk-admin-x' });
  assert.equal(res.status, 500);
  assert.equal(existsSync(file), false);
});

test('API org sources list after every subscription source, Anthropic before OpenAI', async () => {
  const { app } = setup();
  await call(app, 'POST', '/api/sources', { provider: 'openai-api', label: 'OpenAI', adminKey: 'sk-admin-x' });
  await call(app, 'POST', '/api/sources', { provider: 'antigravity' });
  await call(app, 'POST', '/api/sources', { provider: 'anthropic-api', label: 'Anthropic', adminKey: KEY });
  const ids = (await (await call(app, 'GET', '/api/sources')).json()).map((s: { id: string }) => s.id);
  assert.deepEqual(ids, ['antigravity', 'anthropic-api:default', 'openai-api:default']);
});

test('removing an org deletes its Keychain item, its instance, its readings and its switch', async () => {
  const { app, kc, file, config } = setup();
  await call(app, 'POST', '/api/sources', { provider: 'openai-api', label: 'OpenAI', adminKey: 'sk-admin-x' });
  await call(app, 'PUT', '/api/sources/openai-api:default', { enabled: false });
  const res = await call(app, 'DELETE', '/api/sources/openai-api:default');
  assert.equal(res.status, 204);
  assert.equal(kc.items.has('openai-api:default'), false);
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), []);
  assert.equal('openai-api:default' in config.get().sources, false);
  const again = await call(app, 'POST', '/api/sources', { provider: 'openai-api', label: 'OpenAI', adminKey: 'sk-admin-y' });
  assert.equal(again.status, 201);
});

test('a Keychain delete failure returns 500 and leaves the source listed', async () => {
  const { app, kc } = setup();
  await call(app, 'POST', '/api/sources', { provider: 'openai-api', label: 'OpenAI', adminKey: 'sk-admin-x' });
  kc.fail.delete = true;
  assert.equal((await call(app, 'DELETE', '/api/sources/openai-api:default')).status, 500);
  const ids = (await (await call(app, 'GET', '/api/sources')).json()).map((s: { id: string }) => s.id);
  assert.deepEqual(ids, ['openai-api:default']);
});

test('replacing a key stores the new one and reads the source once', async () => {
  const { app, kc, reads, setTime } = setup();
  await call(app, 'POST', '/api/sources', { provider: 'anthropic-api', label: 'Anthropic', adminKey: KEY });
  const readsBefore = reads.count;
  setTime(18, 5);
  const res = await call(app, 'PUT', '/api/sources/anthropic-api:default/key', { adminKey: 'sk-ant-admin01-NEW' });
  assert.equal(res.status, 200);
  assert.equal(kc.items.get('anthropic-api:default'), 'sk-ant-admin01-NEW');
  assert.equal(reads.count, readsBefore + 1);
  const status = await res.json();
  assert.equal(status.hasKey, true);
  assert.equal(status.ok, true);
  assert.equal(status.checkedAt, new Date(2026, 10, 26, 18, 5).toISOString());
  assert.equal((await call(app, 'PUT', '/api/sources/anthropic-api:default/key', { adminKey: 'bad key' })).status, 400);
  assert.equal((await call(app, 'PUT', '/api/sources/nope/key', { adminKey: 'sk-x' })).status, 404);
});

test('replacing a key on a subscription source returns 400', async () => {
  const { app } = setup();
  await call(app, 'POST', '/api/sources', { provider: 'antigravity' });
  assert.equal((await call(app, 'PUT', '/api/sources/antigravity/key', { adminKey: 'sk-x' })).status, 400);
});

test('the source list reports hasKey for API orgs only', async () => {
  const { app, kc } = setup();
  await call(app, 'POST', '/api/sources', { provider: 'antigravity' });
  await call(app, 'POST', '/api/sources', { provider: 'openai-api', label: 'OpenAI', adminKey: 'sk-admin-x' });
  kc.items.delete('openai-api:default');
  const sources = await (await call(app, 'GET', '/api/sources')).json();
  assert.equal('hasKey' in sources[0], false);
  assert.equal(sources[1].hasKey, false);
});
