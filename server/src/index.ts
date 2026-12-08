import { serve } from '@hono/node-server';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.ts';
import { ConfigStore } from './config.ts';
import { DeviceScreen } from './device-screen.ts';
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
const app = createApp({ config, registry, screen, instances, keychain });

// Listen on loopback only; the default would listen on every interface.
serve({ fetch: app.fetch, hostname: '127.0.0.1', port: 8787 }, (info) => {
  console.log(`TRMNL Dash server on http://127.0.0.1:${info.port}`);
  new Scheduler({ registry, screen, now }).start();
});
