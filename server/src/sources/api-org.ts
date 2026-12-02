import type { Keychain } from '../keychain.ts';
import type { FetchLike } from '../trmnl.ts';

const TIMEOUT_MS = 30_000;

/** Reads the org's Admin key from the Keychain, or fails the read before any request is sent. */
export async function adminKey(keychain: Keychain, id: string): Promise<string> {
  const key = await keychain.get(id);
  if (!key) throw new Error('No Admin key set. Paste one with Replace key.');
  return key;
}

/** The first instant of the current UTC month. Both providers bucket costs by UTC day. */
export const monthStartUtc = (now: Date) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

/** Sums to whole cents, so float noise never reaches the device or a push-on-change comparison. */
export const toCents = (usd: number) => Math.round(usd * 100) / 100;

/**
 * GETs one JSON document. A rejected key and any other failure throw with the provider's own message,
 * with every occurrence of the key removed, and nothing is retried: the next tick reads again.
 */
export async function getJson<T>(fetchImpl: FetchLike, provider: string, url: URL, headers: Record<string, string>, key: string): Promise<T> {
  const response = await fetchImpl(url.toString(), { method: 'GET', headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
  const text = await response.text();
  if (response.ok) return JSON.parse(text) as T;
  if (response.status === 401 || response.status === 403) throw new Error(`${provider} rejected the Admin key (${response.status})`);
  let message = '';
  try {
    message = (JSON.parse(text) as { error?: { message?: string } }).error?.message ?? '';
  } catch {
    // Not JSON: the status alone says enough.
  }
  message = message.split(key).join('[key]').slice(0, 200);
  throw new Error(`${provider} answered ${response.status}${message ? `: ${message}` : ''}`);
}
