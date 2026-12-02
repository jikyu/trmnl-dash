// Stands in for `codex app-server`: newline-delimited JSON-RPC on stdio, replaying recorded results.
// Usage: node fake-app-server.mjs <mode> [rate-limits.json]
// Modes: ok, error-32600, echo-home (answers with an error naming CODEX_HOME), exit-early, hang,
// usage-error (the token-usage read fails), rate-limits-only (only the rate-limit read is answered).
// When FAKE_CODEX_LOG is set, every method received is appended to that file, one per line.
import { appendFileSync, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';

const [mode, resultFile] = process.argv.slice(2);
if (mode === 'exit-early') process.exit(3);

const fixture = (name) => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8'));
let initializeAnswered = false;
let initialized = false;
const send = (m) => process.stdout.write(JSON.stringify(m) + '\n');

createInterface({ input: process.stdin }).on('line', (line) => {
  const msg = JSON.parse(line);
  if (process.env.FAKE_CODEX_LOG) appendFileSync(process.env.FAKE_CODEX_LOG, `${msg.method}\n`);
  if (mode === 'hang') return;
  if (msg.method === 'initialize') {
    setTimeout(() => {
      initializeAnswered = true;
      send({ id: msg.id, result: { userAgent: 'fake' } });
      // The real server sends notifications between responses.
      send({ method: 'remoteControl/status/changed', params: { status: 'disabled' } });
    }, 20);
  } else if (msg.method === 'initialized') {
    if (!initializeAnswered) send({ id: null, error: { code: -32600, message: 'initialized before initialize result' } });
    initialized = true;
  } else if (!initialized) {
    send({ id: msg.id, error: { code: -32002, message: 'Not initialized' } });
  } else if (msg.method === 'account/rateLimits/read') {
    if (msg.params?.excludeResetCreditDetails !== true) return send({ id: msg.id, error: { code: -32602, message: 'expected excludeResetCreditDetails' } });
    if (mode === 'echo-home') return send({ id: msg.id, error: { code: -32600, message: `CODEX_HOME=${process.env.CODEX_HOME}` } });
    if (mode === 'error-32600') return send({ id: msg.id, error: { code: -32600, message: 'codex account authentication required to read rate limits' } });
    send({ id: msg.id, result: JSON.parse(readFileSync(resultFile, 'utf8')) });
  } else if (mode === 'rate-limits-only') {
    // Never answers the account or usage read.
  } else if (msg.method === 'account/read') {
    if (msg.params?.refreshToken) return send({ id: msg.id, error: { code: -32602, message: 'unexpected token refresh' } });
    send({ id: msg.id, result: fixture('./account.json') });
  } else if (msg.method === 'account/usage/read') {
    if (mode === 'usage-error') return send({ id: msg.id, error: { code: -32600, message: 'token usage needs ChatGPT sign-in' } });
    send({ id: msg.id, result: fixture('./usage.json') });
  }
});
