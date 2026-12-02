import { test } from 'node:test';
import assert from 'node:assert/strict';
import { anthropicApiSource } from '../src/sources/anthropic-api.ts';
import { SourceRegistry } from '../src/sources/index.ts';
import { ConfigStore } from '../src/config.ts';
import { factTime, redact } from '../src/capture.ts';
import { fakeKeychain } from './app-fixture.ts';
import { fakeFetch, fixture, type Request } from './api-fetch.ts';
import { tempDir } from './helpers.ts';

const instance = { id: 'anthropic-api:default', provider: 'anthropic-api', label: 'Anthropic' } as const;
const KEY = 'sk-ant-admin01-SECRET_abc';
const NOW = new Date('2026-12-02T03:30:00Z');

function setup(responses: [number, string][], requests: Request[] = []) {
  const kc = fakeKeychain();
  kc.items.set(instance.id, KEY);
  return { kc, source: anthropicApiSource(instance, { keychain: kc.keychain, fetch: fakeFetch(responses, requests), now: () => NOW }) };
}

test('two pages of costs sum to month-to-date spend in dollars, with the data freshness', async () => {
  const requests: Request[] = [];
  const { source } = setup([[200, fixture('anthropic-api/cost-page1.json')], [200, fixture('anthropic-api/cost-page2.json')]], requests);
  const { readings, capture } = await source.read();
  assert.deepEqual(readings, [
    { provider: 'anthropic-api', key: 'anthropic-api:default', name: 'Anthropic', windows: {}, spend: { usd: 42.1, asOf: '2026-12-02T01:15:00Z' } },
  ]);
  const facts = Object.fromEntries(capture.summary.map((f) => [f.label, f.value]));
  assert.equal(facts['This month'], '$42.10');
  assert.equal(facts['Data as of'], factTime(new Date('2026-12-02T01:15:00Z')));
  assert.equal(facts['claude-opus-5'], '$31.25');
  assert.equal(facts['claude-haiku-5'], '$0.35');
  assert.equal((capture.raw.data as unknown[]).length, 3);
  assert.equal(requests[1].url.searchParams.get('page'), 'page_abc');
});

test('the request starts at the first of the current UTC month and carries the beta header and the key', async () => {
  const requests: Request[] = [];
  const kc = fakeKeychain();
  kc.items.set(instance.id, KEY);
  // 00:30 on Dec 1 in UTC-8 is still Dec 1 in UTC, but 23:30 on Nov 30 in UTC-8 is Dec 1 07:30 UTC.
  const source = anthropicApiSource(instance, {
    keychain: kc.keychain,
    fetch: fakeFetch([[200, fixture('anthropic-api/cost-page2.json')]], requests),
    now: () => new Date('2026-12-01T07:30:00Z'),
  });
  await source.read();
  const [{ url, headers }] = requests;
  assert.equal(url.origin + url.pathname, 'https://api.anthropic.com/v1/organizations/analytics/cost');
  assert.equal(url.searchParams.get('starting_at'), '2026-12-01T00:00:00Z');
  assert.deepEqual(url.searchParams.getAll('group_by[]'), ['model']);
  assert.equal(url.searchParams.has('time_bucket_width'), false);
  assert.equal(headers['x-api-key'], KEY);
  assert.equal(headers['anthropic-beta'], 'analytics-usage-cost-2026-08-24');
  assert.ok(headers['anthropic-version']);
});

test('a rejected key keeps the last spend, names the rejection, and never shows the key', async () => {
  const { source } = setup([
    [200, fixture('anthropic-api/cost-page2.json')],
    [401, JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: `invalid x-api-key ${KEY}` } })],
  ]);
  const registry = new SourceRegistry(() => [source], new ConfigStore(tempDir()), () => NOW);
  await registry.refreshEnabled();
  await registry.refreshEnabled();
  const [status] = registry.statuses();
  assert.equal(status.ok, false);
  assert.match(status.error!, /Anthropic rejected the Admin key \(401\)/);
  assert.equal(status.readings[0].spend?.usd, 0.35);
  assert.match(status.fixHint, /Admin key/);
  assert.doesNotMatch(JSON.stringify([status, registry.debug()]), /SECRET_abc/);
});

test('a 429 or a network error fails the read without a retry', async () => {
  const requests: Request[] = [];
  const { source } = setup([[429, JSON.stringify({ error: { message: 'rate limited' } })]], requests);
  await assert.rejects(source.read(), /Anthropic answered 429: rate limited/);
  assert.equal(requests.length, 1);
  const down = setup([]);
  await assert.rejects(down.source.read(), /ECONNREFUSED/);
});

test('a missing Keychain item fails the read before any request', async () => {
  const requests: Request[] = [];
  const { kc, source } = setup([[200, '{}']], requests);
  kc.items.clear();
  await assert.rejects(source.read(), /No Admin key set/);
  assert.equal(requests.length, 0);
});

test('the recorded cost pages keep their amounts through redaction', () => {
  for (const page of ['anthropic-api/cost-page1.json', 'anthropic-api/cost-page2.json']) {
    const body = JSON.parse(fixture(page));
    assert.deepEqual(redact(body), body);
  }
});
