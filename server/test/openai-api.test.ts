import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openaiApiSource } from '../src/sources/openai-api.ts';
import { redact } from '../src/capture.ts';
import { fakeKeychain } from './app-fixture.ts';
import { fakeFetch, fixture, type Request } from './api-fetch.ts';

const instance = { id: 'openai-api:default', provider: 'openai-api', label: 'OpenAI' } as const;
const KEY = 'sk-admin-SECRET_xyz';
const NOW = new Date('2026-12-02T03:30:00Z');

function setup(responses: [number, string][], requests: Request[] = []) {
  const kc = fakeKeychain();
  kc.items.set(instance.id, KEY);
  return openaiApiSource(instance, { keychain: kc.keychain, fetch: fakeFetch(responses, requests), now: () => NOW });
}

test('daily buckets over two pages sum to month-to-date spend, with the spend limit', async () => {
  const requests: Request[] = [];
  const source = setup(
    [[200, fixture('openai-api/costs-page1.json')], [200, fixture('openai-api/costs-page2.json')], [200, fixture('openai-api/spend-limit.json')]],
    requests,
  );
  const { readings, capture } = await source.read();
  assert.deepEqual(readings, [{ provider: 'openai-api', key: 'openai-api:default', name: 'OpenAI', windows: {}, spend: { usd: 18.4 } }]);
  const facts = Object.fromEntries(capture.summary.map((f) => [f.label, f.value]));
  assert.equal(facts['This month'], '$18.40');
  assert.equal(facts['Data as of'], 'not stated; costs come in daily buckets');
  assert.equal(facts['Monthly spend limit'], '$100.00');
  assert.equal(facts['gpt-6, input'], '$12.90');
  assert.equal(facts['gpt-6, output'], '$5.50');
  const [first, second, limit] = requests;
  assert.equal(first.url.origin + first.url.pathname, 'https://api.openai.com/v1/organization/costs');
  assert.equal(first.url.searchParams.get('start_time'), String(Date.UTC(2026, 11, 1) / 1000));
  assert.equal(first.url.searchParams.get('bucket_width'), '1d');
  assert.equal(first.url.searchParams.get('group_by'), 'line_item');
  assert.equal(first.headers.authorization, `Bearer ${KEY}`);
  assert.equal(second.url.searchParams.get('page'), 'page_2');
  assert.equal(limit.url.pathname, '/v1/organization/spend_limit');
});

test('a failed spend limit read still gives the spend, without the limit', async () => {
  const source = setup([[200, fixture('openai-api/costs-page2.json')], [404, JSON.stringify({ error: { message: 'No spend limit' } })]]);
  const { readings, capture } = await source.read();
  assert.equal(readings[0].spend?.usd, 2.65);
  assert.equal(capture.summary.some((f) => f.label === 'Monthly spend limit'), false);
  assert.deepEqual(capture.raw.spendLimit, { error: 'OpenAI answered 404: No spend limit' });
});

test('a rejected key names the rejection, and an error that echoes the key is scrubbed', async () => {
  const source = setup([[401, JSON.stringify({ error: { message: `Incorrect API key provided: ${KEY}` } })]]);
  await assert.rejects(source.read(), (err: Error) => {
    assert.match(err.message, /OpenAI rejected the Admin key \(401\)/);
    assert.doesNotMatch(err.message, /SECRET_xyz/);
    return true;
  });
  const other = setup([[500, JSON.stringify({ error: { message: `upstream saw ${KEY}` } })]]);
  await assert.rejects(other.read(), (err: Error) => !err.message.includes('SECRET_xyz') && /OpenAI answered 500/.test(err.message));
});

test('the recorded cost pages keep their amounts through redaction', () => {
  for (const page of ['openai-api/costs-page1.json', 'openai-api/costs-page2.json', 'openai-api/spend-limit.json']) {
    const body = JSON.parse(fixture(page));
    assert.deepEqual(redact(body), body);
  }
});
