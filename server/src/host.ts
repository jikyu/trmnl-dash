import { networkInterfaces } from 'node:os';
import { DEVICE_PORT } from './device-app.ts';
import { runProcess, type RunProcess } from './process.ts';

/**
 * The address to enter as the device's server: the IPv4 address of the interface that holds the default
 * route, on the device port. It is worked out on each call, so a changed address shows. Undefined when the
 * Mac has no default route or that interface has no IPv4 address.
 */
export async function deviceServerUrl(
  run: RunProcess = runProcess,
  interfaces: () => ReturnType<typeof networkInterfaces> = networkInterfaces,
): Promise<string | undefined> {
  const route = await run('route', ['-n', 'get', 'default'], { timeoutMs: 5_000 }).catch(() => undefined);
  const name = route?.code === 0 ? /^\s*interface:\s*(\S+)/m.exec(route.stdout)?.[1] : undefined;
  if (!name) return undefined;
  const address = interfaces()[name]?.find((i) => i.family === 'IPv4' && !i.internal)?.address;
  return address && `http://${address}:${DEVICE_PORT}`;
}
