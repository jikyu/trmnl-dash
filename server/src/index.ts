import { serve } from '@hono/node-server';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.ts';
import { ConfigStore } from './config.ts';
import { createDeviceApp, DEVICE_PORT } from './device-app.ts';
import { DeviceScreen } from './device-screen.ts';
import { DeviceStore } from './device.ts';
import { deviceServerUrl } from './host.ts';
import { Instances } from './instances.ts';
import { securityKeychain } from './keychain.ts';
import { Scheduler } from './scheduler.ts';
import { instanceSources, SourceRegistry } from './sources/index.ts';

const dataDir = fileURLToPath(new URL('../data/', import.meta.url));
const now = () => new Date();
const config = new ConfigStore(dataDir);
const instances = new Instances(dataDir);
const keychain = securityKeychain();
const registry = new SourceRegistry(() => instanceSources(instances, { keychain }), config, now);
const screen = new DeviceScreen();
const devices = new DeviceStore(dataDir, now);
const app = createApp({ config, registry, screen, devices, instances, keychain, serverUrl: () => deviceServerUrl() });

// The dashboard listens on loopback only; the default would listen on every interface.
serve({ fetch: app.fetch, hostname: '127.0.0.1', port: 8787 }, (info) => {
  console.log(`TRMNL Dash dashboard server on http://127.0.0.1:${info.port}`);
  new Scheduler({ registry, screen, now }).start();
});

// The device routes answer the home network on every interface, so a changed address keeps working.
serve({ fetch: createDeviceApp({ devices, screen }).fetch, hostname: '0.0.0.0', port: DEVICE_PORT }, async () => {
  console.log(`TRMNL Dash device server on ${(await deviceServerUrl()) ?? `port ${DEVICE_PORT}, with no home-network address yet`}`);
});
