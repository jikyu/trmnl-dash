import { test } from 'node:test';
import assert from 'node:assert/strict';
import { redact } from '../src/capture.ts';

test('redaction drops secret-like keys at any depth and keeps usage fields', () => {
  const raw = {
    email: 'me@example.com',
    planType: 'pro',
    token: 'abc',
    nested: {
      session_id: 's-1',
      apiKey: 'k-1',
      usedPercent: 40,
      deeper: [{ Authorization: 'Bearer x', credential_expires_at: '2026-12-31', limit: '10' }],
    },
  };
  assert.deepEqual(redact(raw), {
    email: 'me@example.com',
    planType: 'pro',
    nested: { usedPercent: 40, deeper: [{ limit: '10' }] },
  });
});

test('redaction keeps token counts and drops string tokens', () => {
  const raw = {
    summary: { lifetimeTokens: 1200, peakDailyTokens: 300 },
    dailyUsageBuckets: [{ startDate: '2026-12-01', tokens: 40 }],
    usage: { input_tokens: 10, cache_read_tokens: 5 },
    access_token: 'a',
    refresh_token: 'r',
    id_token: 'i',
    tokens: { access: 'x' },
  };
  assert.deepEqual(redact(raw), {
    summary: { lifetimeTokens: 1200, peakDailyTokens: 300 },
    dailyUsageBuckets: [{ startDate: '2026-12-01', tokens: 40 }],
    usage: { input_tokens: 10, cache_read_tokens: 5 },
  });
});

test('redaction leaves strings and arrays alone', () => {
  assert.equal(redact('session token text'), 'session token text');
  assert.deepEqual(redact(['token', 1, null]), ['token', 1, null]);
});
