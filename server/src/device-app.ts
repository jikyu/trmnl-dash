import { Hono } from 'hono';
import type { DeviceScreen } from './device-screen.ts';
import type { DeviceStore } from './device.ts';

/** The port the device app listens on, on every interface, beside the dashboard's 8787 on loopback. */
export const DEVICE_PORT = 8788;
/** Seconds until the device checks in again. */
export const REFRESH_RATE = 60;

const WAITING_MESSAGE = 'Approve this device in TRMNL Dash.';

export type DeviceAppDeps = { devices: DeviceStore; screen: DeviceScreen };

const numberHeader = (value: string | undefined) => (value === undefined || value === '' || isNaN(Number(value)) ? undefined : Number(value));

/**
 * The routes the device calls under TRMNL's BYOS contract, and nothing else, so the home network reaches
 * no dashboard route. No answer sets `reset_firmware` or uses status 500, which wipe the device's Wi-Fi
 * and server address, or status 202, which makes it poll every few seconds. A refusal is HTTP 401, which
 * the device treats as a failed check-in and retries later.
 */
export function createDeviceApp({ devices, screen }: DeviceAppDeps) {
  const app = new Hono();

  app.get('/api/setup', (c) => {
    const mac = c.req.header('ID');
    if (!mac) return c.json({ error: 'Unauthorized' }, 401);
    const registration = devices.noteSetupRequest({
      mac,
      model: c.req.header('Model'),
      firmware: c.req.header('FW-Version'),
      width: numberHeader(c.req.header('Width')),
      height: numberHeader(c.req.header('Height')),
    });
    if (!registration) return c.json({ status: 404, message: WAITING_MESSAGE });
    return c.json({ status: 200, api_key: registration.apiKey, friendly_id: registration.friendlyId, image_url: '' });
  });

  const authorized = (header: (name: string) => string | undefined) => devices.authorize(header('ID'), header('Access-Token'));

  app.get('/api/display', (c) => {
    if (!authorized((name) => c.req.header(name))) return c.json({ error: 'Unauthorized' }, 401);
    const checkIn = {
      batteryVoltage: numberHeader(c.req.header('Battery-Voltage')),
      rssi: numberHeader(c.req.header('RSSI')),
      firmware: c.req.header('FW-Version'),
      model: c.req.header('Model'),
    };
    devices.recordCheckIn(Object.fromEntries(Object.entries(checkIn).filter(([, v]) => v !== undefined)));
    const image = screen.current;
    // The image URL takes the host the device reached, so the device sends its key with the download.
    const named = image ? { filename: image.name, image_url: `http://${c.req.header('host')}/images/${image.name}` } : {};
    return c.json({ status: 0, refresh_rate: REFRESH_RATE, update_firmware: false, ...named });
  });

  app.get('/images/:file', (c) => {
    if (!authorized((name) => c.req.header(name))) return c.json({ error: 'Unauthorized' }, 401);
    const png = screen.image(c.req.param('file'));
    if (!png) return c.json({ error: 'Not found' }, 404);
    return c.body(new Uint8Array(png), 200, { 'content-type': 'image/png' });
  });

  app.post('/api/log', (c) => c.body(null, 204));

  return app;
}
