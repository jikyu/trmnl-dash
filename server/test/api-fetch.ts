import { readFileSync } from 'node:fs';
import type { FetchLike } from '../src/sources/api-org.ts';

export type Request = { url: URL; headers: Record<string, string> };

export const fixture = (path: string) => readFileSync(new URL(`./fixtures/${path}`, import.meta.url), 'utf8');

/** A fetch that answers from a queue of [status, body] pairs and records each request. */
export function fakeFetch(responses: [number, string][], requests: Request[] = []): FetchLike {
  return async (url, init) => {
    requests.push({ url: new URL(url), headers: Object.fromEntries(Object.entries((init.headers ?? {}) as Record<string, string>)) });
    const next = responses.shift();
    if (!next) throw new Error('fetch failed: ECONNREFUSED');
    return new Response(next[1], { status: next[0], headers: { 'content-type': 'application/json' } });
  };
}
