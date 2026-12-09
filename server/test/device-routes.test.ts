import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDeviceApp } from '../src/device-app.ts';
import { DeviceScreen } from '../src/device-screen.ts';
import { DeviceStore } from '../src/device.ts';
import type { ProviderUsage } from '../src/types.ts';
import { tempDir } from './helpers.ts';

const MAC = 'AA:BB:CC:DD:EE:FF';
const HOST = '192.168.0.61:8788';
const NOW = new Date(2026, 11, 9, 18, 0);

const reading = (usedPct: number): ProviderUsage => ({
  provider: 'codex',
  key: 'codex',
  name: 'Codex',
  ok: true,
  fetchedAt: NOW.toISOString(),
  windows: { weekly: { usedPct } },
});

function setup() {
  const devices = new DeviceStore(tempDir(), () => NOW);
  const screen = new DeviceScreen();
  const app = createDeviceApp({ devices, screen });
  const get = (path: string, headers: Record<string, string> = {}) => app.request(path, { headers: { host: HOST, ...headers } });
  const setupRequest = (mac = MAC) => get('/api/setup', { ID: mac, Model: 'og', 'FW-Version': '1.7.1', Width: '800', Height: '480' });
  /** Approves the device and returns the key its next setup request receives. */
  const register = async () => {
    await setupRequest();
    devices.approve(MAC);
    return (await (await setupRequest()).json()).api_key as string;
  };
  const display = (key?: string) =>
    get('/api/display', { ID: MAC, ...(key === undefined ? {} : { 'Access-Token': key }), 'Battery-Voltage': '4.1', RSSI: '-60' });
  return { app, devices, screen, get, setupRequest, register, display };
}

test('an unknown device asking for a key gets the waiting answer and no key', async () => {
  const { setupRequest, devices } = setup();
  const res = await setupRequest();
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.status, 404);
  assert.match(body.message, /TRMNL Dash/);
  assert.equal('api_key' in body, false);
  assert.equal(devices.publicView().waiting?.mac, MAC);
});

test('an approved device gets its key once, and a second request waits again', async () => {
  const { setupRequest, devices } = setup();
  await setupRequest();
  devices.approve(MAC);
  const first = await (await setupRequest()).json();
  assert.equal(first.status, 200);
  assert.match(first.api_key, /^[A-Za-z0-9_-]{32}$/);
  assert.match(first.friendly_id, /^[A-Z0-9]{6}$/);
  assert.equal(first.image_url, '');
  const second = await (await setupRequest()).json();
  assert.equal(second.status, 404);
  assert.equal('api_key' in second, false);
});

test('a check-in names the current image at the host the device used and asks again in 60 seconds', async () => {
  const { register, display, screen, devices } = setup();
  const key = await register();
  screen.update([reading(41)], NOW);
  const body = await (await display(key)).json();
  const name = screen.current!.name;
  assert.deepEqual(body, { status: 0, refresh_rate: 60, update_firmware: false, filename: name, image_url: `http://${HOST}/images/${name}` });
  assert.deepEqual(devices.publicView().lastCheckIn, { at: NOW.toISOString(), batteryVoltage: 4.1, rssi: -60 });
});

test('two check-ins with no change in between name the same image', async () => {
  const { register, display, screen } = setup();
  const key = await register();
  screen.update([reading(41)], NOW);
  const a = await (await display(key)).json();
  screen.update([reading(41)], NOW);
  const b = await (await display(key)).json();
  assert.equal(a.filename, b.filename);
});

test('before the first image exists, a check-in names no image', async () => {
  const { register, display } = setup();
  const body = await (await display(await register())).json();
  assert.deepEqual(body, { status: 0, refresh_rate: 60, update_firmware: false });
});

test('a check-in with a wrong or missing key gets 401 and no usage data', async () => {
  const { register, display, screen } = setup();
  await register();
  screen.update([reading(41)], NOW);
  for (const res of [await display('wrong'), await display()]) {
    assert.equal(res.status, 401);
    const text = await res.text();
    assert.doesNotMatch(text, /Codex|41|images|trmnl-dash/);
  }
});

test('the current and previous images need the key, and older ones are gone', async () => {
  const { register, get, screen } = setup();
  const key = await register();
  const auth = { ID: MAC, 'Access-Token': key };
  screen.update([reading(1)], NOW);
  const oldest = screen.current!.name;
  screen.update([reading(2)], NOW);
  const previous = screen.current!.name;
  screen.update([reading(3)], NOW);
  const current = screen.current!;
  const res = await get(`/images/${current.name}`, auth);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await res.arrayBuffer()), current.png);
  assert.equal((await get(`/images/${previous}`, auth)).status, 200);
  assert.equal((await get(`/images/${oldest}`, auth)).status, 404);
  assert.equal((await get(`/images/${current.name}`)).status, 401);
});

test('no device answer can reset the device, poll fast, or update its firmware', async () => {
  const { register, display, setupRequest, get, screen } = setup();
  const key = await register();
  screen.update([reading(1)], NOW);
  const answers = [await setupRequest(), await setupRequest('11:22:33:44:55:66'), await display(key), await display('wrong'), await get('/api/display')];
  for (const res of answers) {
    const text = await res.text();
    if (!text) continue;
    const body = JSON.parse(text);
    assert.notEqual(body.status, 500);
    assert.notEqual(body.status, 202);
    assert.equal('reset_firmware' in body, false);
    assert.notEqual(body.update_firmware, true);
  }
});

test('the device app does not serve dashboard routes', async () => {
  const { get } = setup();
  for (const path of ['/api/sources', '/api/sources/x/key', '/api/debug', '/api/device', '/']) {
    assert.equal((await get(path, { host: '127.0.0.1:8787' })).status, 404, path);
  }
});

test('a device log post is accepted and ignored', async () => {
  const { app } = setup();
  const res = await app.request('/api/log', { method: 'POST', headers: { host: HOST }, body: '{"logs":[]}' });
  assert.equal(res.status, 204);
});

test('the device routes log no key', async (t) => {
  const lines: unknown[] = [];
  for (const method of ['log', 'info', 'warn', 'error'] as const) t.mock.method(console, method, (...args: unknown[]) => lines.push(args));
  const { register, display, screen } = setup();
  const key = await register();
  screen.update([reading(1)], NOW);
  await display(key);
  await display('wrong');
  assert.doesNotMatch(JSON.stringify(lines), new RegExp(key));
});
