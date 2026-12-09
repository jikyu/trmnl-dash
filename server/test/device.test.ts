import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DeviceStore } from '../src/device.ts';
import { tempDir } from './helpers.ts';

const A = 'AA:BB:CC:00:00:01';
const B = 'AA:BB:CC:00:00:02';
const NOW = new Date(2026, 11, 9, 18, 0);
const info = (mac: string) => ({ mac, model: 'og', firmware: '1.7.1', width: 800, height: 480 });

/** Approves `mac` and returns the key its first setup request receives. */
function register(store: DeviceStore, mac: string): string {
  store.noteSetupRequest(info(mac));
  assert.ok(store.approve(mac));
  return store.noteSetupRequest(info(mac))!.apiKey;
}

test('a setup request from an unknown device waits and gets nothing', () => {
  const store = new DeviceStore(tempDir(), () => NOW);
  assert.equal(store.noteSetupRequest(info(A)), undefined);
  assert.deepEqual(store.publicView().waiting, { ...info(A), at: NOW.toISOString() });
  assert.equal(store.publicView().registered, undefined);
});

test('approving the waiting device writes device.json 0600 and shows no key', () => {
  const dir = tempDir();
  const store = new DeviceStore(dir, () => NOW);
  store.noteSetupRequest(info(A));
  const registered = store.approve(A)!;
  assert.equal(registered.mac, A);
  assert.match(registered.friendlyId, /^[A-Z0-9]{6}$/);
  assert.equal(store.publicView().waiting, undefined);
  const file = join(dir, 'device.json');
  assert.equal(statSync(file).mode & 0o777, 0o600);
  const { apiKey } = JSON.parse(readFileSync(file, 'utf8'));
  assert.match(apiKey, /^[A-Za-z0-9_-]{32}$/);
  assert.doesNotMatch(JSON.stringify(store.publicView()), new RegExp(apiKey));
  assert.doesNotMatch(JSON.stringify(registered), new RegExp(apiKey));
});

test('approving a device that is not the waiting one fails and changes nothing', () => {
  const dir = tempDir();
  const store = new DeviceStore(dir, () => NOW);
  store.noteSetupRequest(info(A));
  assert.equal(store.approve(B), undefined);
  assert.equal(store.publicView().waiting?.mac, A);
  assert.equal(store.publicView().registered, undefined);
});

test('the key is handed out once, and later setup requests from that device wait for approval', () => {
  const store = new DeviceStore(tempDir(), () => NOW);
  const key = register(store, A);
  assert.equal(store.noteSetupRequest(info(A)), undefined);
  assert.equal(store.publicView().waiting?.mac, A);
  assert.equal(store.authorize(A, key), true);
});

test('approving a second device ends the first one’s key', () => {
  const store = new DeviceStore(tempDir(), () => NOW);
  const keyA = register(store, A);
  const keyB = register(store, B);
  assert.equal(store.authorize(A, keyA), false);
  assert.equal(store.authorize(B, keyB), true);
});

test('authorize refuses a wrong, missing or shortened key', () => {
  const store = new DeviceStore(tempDir(), () => NOW);
  const key = register(store, A);
  assert.equal(store.authorize(A, 'x'.repeat(32)), false);
  assert.equal(store.authorize(A, undefined), false);
  assert.equal(store.authorize(A, key.slice(0, -1)), false);
  assert.equal(store.authorize(undefined, key), false);
});

test('a new store on the same data dir keeps the registration and whether its key was handed out', () => {
  const dir = tempDir();
  const first = new DeviceStore(dir, () => NOW);
  first.noteSetupRequest(info(A));
  first.approve(A);
  const reloaded = new DeviceStore(dir, () => NOW);
  const { apiKey } = reloaded.noteSetupRequest(info(A))!;
  assert.equal(reloaded.authorize(A, apiKey), true);
  assert.equal(new DeviceStore(dir, () => NOW).noteSetupRequest(info(A)), undefined);
});

test('MAC addresses match in any letter case', () => {
  const store = new DeviceStore(tempDir(), () => NOW);
  store.noteSetupRequest(info(A.toLowerCase()));
  assert.ok(store.approve(A));
  const { apiKey } = store.noteSetupRequest(info(A.toLowerCase()))!;
  assert.equal(store.authorize(A.toLowerCase(), apiKey), true);
});

test('a check-in is kept for the registered device', () => {
  const store = new DeviceStore(tempDir(), () => NOW);
  register(store, A);
  store.recordCheckIn({ batteryVoltage: 4.1, rssi: -60, firmware: '1.7.1', model: 'og' });
  assert.deepEqual(store.publicView().lastCheckIn, { at: NOW.toISOString(), batteryVoltage: 4.1, rssi: -60, firmware: '1.7.1', model: 'og' });
});
