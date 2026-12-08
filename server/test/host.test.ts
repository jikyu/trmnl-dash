import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { NetworkInterfaceInfo } from 'node:os';
import { deviceServerUrl } from '../src/host.ts';
import type { RunProcess } from '../src/process.ts';

const ROUTE = `   route to: default
destination: default
       mask: default
    gateway: 192.168.0.1
  interface: en0
      flags: <UP,GATEWAY,DONE,STATIC,PRCLONING,GLOBAL>
`;

const v4 = (address: string, internal = false) => ({ address, family: 'IPv4', internal }) as NetworkInterfaceInfo;
const v6 = (address: string) => ({ address, family: 'IPv6', internal: false }) as NetworkInterfaceInfo;

test('the server URL is the default route interface’s IPv4 address on the device port', async () => {
  const calls: string[][] = [];
  const run: RunProcess = async (command, args) => {
    calls.push([command, ...args]);
    return { code: 0, stdout: ROUTE, stderr: '' };
  };
  const interfaces = () => ({ en0: [v6('fe80::1'), v4('192.168.0.61')], en7: [v4('10.0.0.5')], lo0: [v4('127.0.0.1', true)] });
  assert.equal(await deviceServerUrl(run, interfaces), 'http://192.168.0.61:8788');
  assert.deepEqual(calls, [['route', '-n', 'get', 'default']]);
});

test('with no default route there is no server URL', async () => {
  const run: RunProcess = async () => ({ code: 1, stdout: '', stderr: 'route: writing to routing socket: not in table' });
  assert.equal(await deviceServerUrl(run, () => ({ en0: [v4('192.168.0.61')] })), undefined);
});

test('an interface with no IPv4 address gives no server URL', async () => {
  const run: RunProcess = async () => ({ code: 0, stdout: ROUTE, stderr: '' });
  assert.equal(await deviceServerUrl(run, () => ({ en0: [v6('fe80::1')] })), undefined);
});
