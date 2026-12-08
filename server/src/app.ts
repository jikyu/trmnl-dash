import { Hono, type Context } from 'hono';
import type { ConfigStore } from './config.ts';
import type { DeviceScreen } from './device-screen.ts';
import type { DeviceStore } from './device.ts';
import { isApiProvider, type Instances } from './instances.ts';
import { isValidKey, type Keychain } from './keychain.ts';
import type { SourceRegistry, SourceStatus } from './sources/index.ts';

export type AppDeps = {
  config: ConfigStore;
  registry: SourceRegistry;
  screen: DeviceScreen;
  devices: DeviceStore;
  instances: Instances;
  keychain: Keychain;
  /** The address the device should use for this server, or undefined when none is found. */
  serverUrl: () => Promise<string | undefined>;
};

const ALLOWED_HOSTS = new Set(['127.0.0.1:8787', 'localhost:8787']);

function isLocalOrigin(origin: string): boolean {
  try {
    const { protocol, hostname } = new URL(origin);
    return (protocol === 'http:' || protocol === 'https:') && (hostname === 'localhost' || hostname === '127.0.0.1');
  } catch {
    return false;
  }
}

export function createApp(deps: AppDeps) {
  const { config, registry, screen, devices, instances, keychain, serverUrl } = deps;
  const app = new Hono();

  // A web page must not reach these routes through DNS rebinding or a cross-site request.
  app.use('/api/*', async (c, next) => {
    const host = c.req.header('host');
    const origin = c.req.header('origin');
    if (!host || !ALLOWED_HOSTS.has(host) || (origin !== undefined && !isLocalOrigin(origin))) {
      return c.json({ error: 'Forbidden' }, 403);
    }
    await next();
  });

  /** API org sources also say whether their Admin key is in the Keychain; the key itself is never returned. */
  const withKey = async (status: SourceStatus) =>
    isApiProvider(status.provider) ? { ...status, hasKey: await keychain.has(status.id).catch(() => false) } : status;

  const badKey = (key: unknown) => typeof key !== 'string' || !isValidKey(key);
  const BAD_KEY = 'Paste the Admin key. It holds only letters, digits, "-" and "_".';
  const keychainFailed = (c: Context, action: string, err: unknown) =>
    c.json({ error: `Could not ${action} the Admin key ${action === 'save' ? 'in' : 'from'} the Keychain: ${(err as Error).message}` }, 500);

  app.get('/api/sources', async (c) => c.json(await Promise.all(registry.statuses().map(withKey))));

  app.get('/api/debug', (c) => c.json(registry.debug()));

  // Adding a source reads it right away, so its card does not wait for the next scheduled read.
  app.post('/api/sources', async (c) => {
    const body = await c.req.json().catch(() => null);
    if (!body || typeof body !== 'object') return c.json({ error: 'Send a JSON object.' }, 400);
    const result = instances.prepare(body);
    if (!result.ok) return c.json({ error: result.error }, result.status);
    const { instance } = result;
    if (isApiProvider(instance.provider)) {
      if (badKey(body.adminKey)) return c.json({ error: BAD_KEY }, 400);
      // The key goes to the Keychain first, so instances.json never lists an org without one.
      try {
        await keychain.set(instance.id, body.adminKey);
      } catch (err) {
        return keychainFailed(c, 'save', err);
      }
    }
    instances.save(instance);
    const source = registry.find(instance.id)!;
    await registry.refresh(source);
    return c.json(await withKey(registry.status(source)), 201);
  });

  app.put('/api/sources/:id/key', async (c) => {
    const source = registry.find(c.req.param('id'));
    if (!source) return c.json({ error: 'No such source.' }, 404);
    if (!isApiProvider(source.provider)) return c.json({ error: 'Only an API org source has an Admin key.' }, 400);
    const body = await c.req.json().catch(() => null);
    if (badKey(body?.adminKey)) return c.json({ error: BAD_KEY }, 400);
    try {
      await keychain.set(source.id, body.adminKey);
    } catch (err) {
      return keychainFailed(c, 'save', err);
    }
    await registry.refresh(source);
    return c.json(await withKey(registry.status(source)));
  });

  app.delete('/api/sources/:id', async (c) => {
    const id = c.req.param('id');
    const instance = instances.find(id);
    if (!instance) return c.json({ error: 'No such source.' }, 404);
    if (isApiProvider(instance.provider)) {
      try {
        await keychain.delete(id);
      } catch (err) {
        return keychainFailed(c, 'delete', err);
      }
    }
    instances.remove(id);
    registry.forget(id);
    const { [id]: _removed, ...sources } = config.get().sources;
    config.update({ sources });
    return c.body(null, 204);
  });

  app.put('/api/sources/:id', async (c) => {
    const source = registry.find(c.req.param('id'));
    if (!source) return c.json({ error: 'No such source.' }, 404);
    const body = await c.req.json().catch(() => null);
    if (typeof body?.enabled !== 'boolean') return c.json({ error: 'Send { "enabled": true | false }.' }, 400);
    config.update({ sources: { ...config.get().sources, [source.id]: body.enabled } });
    return c.json(await withKey(registry.status(source)));
  });

  app.post('/api/sources/:id/test', async (c) => {
    const source = registry.find(c.req.param('id'));
    if (!source) return c.json({ error: 'No such source.' }, 404);
    await registry.refresh(source);
    return c.json(await withKey(registry.status(source)));
  });

  app.get('/api/device', async (c) => c.json({ serverUrl: (await serverUrl()) ?? null, ...devices.publicView() }));

  app.post('/api/device/approve', async (c) => {
    const body = await c.req.json().catch(() => null);
    if (typeof body?.mac !== 'string') return c.json({ error: 'Send { "mac": "<the waiting device\'s MAC address>" }.' }, 400);
    const registered = devices.approve(body.mac);
    if (!registered) return c.json({ error: 'That device is no longer waiting. Check the MAC address and approve again.' }, 409);
    return c.json(registered);
  });

  app.get('/api/device/screen', (c) => {
    const image = screen.current;
    return c.json({ name: image?.name ?? null, rows: image?.rows ?? [], updated: image?.updated ?? null });
  });

  app.get('/api/device/screen.png', (c) => {
    const image = screen.current;
    if (!image) return c.json({ error: 'No screen is drawn yet.' }, 404);
    return c.body(new Uint8Array(image.png), 200, { 'content-type': 'image/png' });
  });

  return app;
}
