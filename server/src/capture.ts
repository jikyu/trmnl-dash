/** Key names that can hold a secret: tokens, session ids, credentials and API keys. */
const SECRET_KEY = /token|secret|password|credential|cookie|session|api[-_]?key|authorization/i;

/**
 * Drops every object key whose name looks like it holds a secret, at any depth. A number or a boolean
 * is never a secret, so counts such as `lifetimeTokens` stay.
 */
export function redact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redact);
  if (value === null || typeof value !== 'object') return value;
  const out: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    if (SECRET_KEY.test(key) && typeof child !== 'number' && typeof child !== 'boolean') continue;
    out[key] = redact(child);
  }
  return out;
}

/** A reset time for a summary fact, such as "Dec 8, 4:27 PM", in the server's time zone. */
export function factTime(date: Date): string {
  return date.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}
