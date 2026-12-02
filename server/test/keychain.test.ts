import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isValidKey, securityKeychain } from '../src/keychain.ts';
import type { RunOptions, RunResult } from '../src/process.ts';

type Call = { command: string; args: string[]; options: RunOptions };

function fakeRun(results: RunResult[], calls: Call[]) {
  return async (command: string, args: string[], options: RunOptions) => {
    calls.push({ command, args, options });
    return results.shift()!;
  };
}

const KEY = 'sk-ant-admin01-AbC_123';

test('setting a key sends it to security -i on stdin, never in the argument list', async () => {
  const calls: Call[] = [];
  await securityKeychain({ run: fakeRun([{ code: 0, stdout: '', stderr: '' }], calls) }).set('anthropic-api:work', KEY);
  assert.equal(calls[0].command, '/usr/bin/security');
  assert.deepEqual(calls[0].args, ['-i']);
  assert.equal(calls[0].options.input, `add-generic-password -U -s trmnl-dash -a anthropic-api:work -w ${KEY}\n`);
  assert.doesNotMatch(JSON.stringify(calls[0].args), /sk-ant/);
});

test('a key with a space, a quote or a newline is refused before security starts', async () => {
  const calls: Call[] = [];
  const keychain = securityKeychain({ run: fakeRun([], calls) });
  for (const bad of ['sk ant', 'sk"ant', "sk'ant", 'sk\nant', '']) {
    assert.equal(isValidKey(bad), false);
    await assert.rejects(keychain.set('openai-api:default', bad), /letters, digits/);
  }
  assert.equal(calls.length, 0);
  assert.equal(isValidKey(KEY), true);
});

test('reading, checking and deleting map security exit codes', async () => {
  const calls: Call[] = [];
  const keychain = securityKeychain({
    run: fakeRun(
      [
        { code: 0, stdout: `${KEY}\n`, stderr: '' },
        { code: 44, stdout: '', stderr: 'not found' },
        { code: 0, stdout: '', stderr: '' },
        { code: 44, stdout: '', stderr: '' },
        { code: 0, stdout: '', stderr: '' },
        { code: 44, stdout: '', stderr: '' },
        { code: 51, stdout: '', stderr: 'denied' },
      ],
      calls,
    ),
  });
  assert.equal(await keychain.get('openai-api:default'), KEY);
  assert.equal(await keychain.get('openai-api:default'), undefined);
  assert.equal(await keychain.has('openai-api:default'), true);
  assert.equal(await keychain.has('openai-api:default'), false);
  await keychain.delete('openai-api:default');
  await keychain.delete('openai-api:default');
  await assert.rejects(keychain.delete('openai-api:default'), /exited with code 51/);
  assert.deepEqual(calls[0].args, ['find-generic-password', '-s', 'trmnl-dash', '-a', 'openai-api:default', '-w']);
  assert.deepEqual(calls[2].args, ['find-generic-password', '-s', 'trmnl-dash', '-a', 'openai-api:default']);
  assert.deepEqual(calls[4].args, ['delete-generic-password', '-s', 'trmnl-dash', '-a', 'openai-api:default']);
});
