import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export function tempDir(): string {
  return mkdtempSync(join(tmpdir(), 'trmnl-dash-'));
}

type Fetchable = { request: (path: string, init?: RequestInit) => Response | Promise<Response> };

/** Sends a request with the local Host header the server expects. */
export function call(app: Fetchable, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  return app.request(path, {
    method,
    headers: { host: '127.0.0.1:8787', ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
