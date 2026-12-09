import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createTestApp, fakeSource, weeklyReading } from './app-fixture.ts';
import { call } from './helpers.ts';

const MAC = 'AA:BB:CC:DD:EE:FF';

test('the device view shows the server URL, the waiting device and the registration, never the key', async () => {
  const { app, devices, dataDir } = createTestApp();
  devices.noteSetupRequest({ mac: MAC, model: 'og', firmware: '1.7.1' });
  const before = await (await call(app, 'GET', '/api/device')).json();
  assert.equal(before.serverUrl, 'http://192.168.0.61:8788');
  assert.equal(before.waiting.mac, MAC);
  assert.equal(before.registered, undefined);

  const approved = await call(app, 'POST', '/api/device/approve', { mac: MAC });
  assert.equal(approved.status, 200);
  const registered = await approved.json();
  assert.equal(registered.mac, MAC);
  const { apiKey } = JSON.parse(readFileSync(join(dataDir, 'device.json'), 'utf8'));
  const after = await (await call(app, 'GET', '/api/device')).text();
  assert.match(after, new RegExp(registered.friendlyId));
  assert.doesNotMatch(after, new RegExp(apiKey));
  assert.doesNotMatch(JSON.stringify(registered), new RegExp(apiKey));
});

test('approving a device that is not waiting answers 409', async () => {
  const { app, devices } = createTestApp();
  devices.noteSetupRequest({ mac: MAC });
  assert.equal((await call(app, 'POST', '/api/device/approve', { mac: '11:22:33:44:55:66' })).status, 409);
  assert.equal((await call(app, 'POST', '/api/device/approve', {})).status, 400);
});

test('the device routes refuse a home-network Host header', async () => {
  const { app } = createTestApp();
  assert.equal((await call(app, 'GET', '/api/device', undefined, { host: '192.168.0.61:8787' })).status, 403);
  assert.equal((await call(app, 'POST', '/api/device/approve', { mac: MAC }, { host: '192.168.0.61:8787' })).status, 403);
});

test('the screen routes show nothing before the first image, then the image and its rows', async () => {
  const { app, scheduler, screen } = createTestApp([fakeSource('codex', { value: [weeklyReading('codex', 41, 'Codex')] })]);
  assert.deepEqual(await (await call(app, 'GET', '/api/device/screen')).json(), { name: null, rows: [], updated: null });
  assert.equal((await call(app, 'GET', '/api/device/screen.png')).status, 404);
  await scheduler.tick();
  const view = await (await call(app, 'GET', '/api/device/screen')).json();
  assert.equal(view.name, screen.current!.name);
  assert.equal(view.updated, 'Nov 26 18:00');
  assert.deepEqual(view.rows, [{ name: 'Codex', weekly: 41, weekly_reset: '' }]);
  const png = await call(app, 'GET', '/api/device/screen.png');
  assert.equal(png.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await png.arrayBuffer()), screen.current!.png);
});
