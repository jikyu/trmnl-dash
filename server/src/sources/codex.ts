import { spawn } from 'node:child_process';
import type { DirInstance } from '../instances.ts';
import type { Fact, Window } from '../types.ts';
import type { Reading, Source } from './index.ts';

type RateLimitWindow = { usedPercent: number; windowDurationMins?: number | null; resetsAt?: number | null };
type RateLimitSnapshot = {
  limitId?: string | null;
  limitName?: string | null;
  primary?: RateLimitWindow | null;
  secondary?: RateLimitWindow | null;
  planType?: string | null;
  credits?: { hasCredits: boolean; unlimited: boolean; balance?: string | null } | null;
  individualLimit?: { limit: string; used: string } | null;
};
type RateLimitsResult = {
  rateLimits: RateLimitSnapshot;
  rateLimitsByLimitId?: Record<string, RateLimitSnapshot> | null;
  rateLimitResetCredits?: { availableCount: number } | null;
};
type AccountResult = { account?: { planType?: string; workspaceName?: string | null } | null };
type UsageResult = { summary?: { lifetimeTokens?: number } };

/** A secondary read that failed or never answered; the device reading does not depend on it. */
type Failed = { error: string };
type Reads = { rateLimits: RateLimitsResult; account: AccountResult | Failed; usage: UsageResult | Failed };

const WINDOW_NAMES: Record<number, string> = { 300: 'session', 10080: 'weekly' };
const WINDOW_LABELS: Record<number, string> = { 300: '5-hour', 10080: 'weekly' };

/** Maps by window length, because the response never says whether primary or secondary is the 5-hour one. */
function toReading(instance: DirInstance, result: RateLimitsResult): Reading {
  const windows: Record<string, Window> = {};
  for (const w of [result.rateLimits.primary, result.rateLimits.secondary]) {
    const name = w?.windowDurationMins ? WINDOW_NAMES[w.windowDurationMins] : undefined;
    if (!w || !name) continue;
    windows[name] = { usedPct: w.usedPercent, ...(w.resetsAt ? { resetsAt: new Date(w.resetsAt * 1000).toISOString() } : {}) };
  }
  return { provider: 'codex', key: instance.id, name: instance.label, windows };
}

const failed = (value: object): value is Failed => 'error' in value;

const resetTime = (seconds: number) =>
  new Date(seconds * 1000).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

function creditsValue(credits: NonNullable<RateLimitSnapshot['credits']>): string {
  if (credits.unlimited) return 'Unlimited';
  if (!credits.hasCredits) return 'None';
  // Codex's own /status rounds the balance string to a whole number of credits.
  return credits.balance == null ? 'Available' : `${Math.round(Number(credits.balance))} credits`;
}

function summarize({ rateLimits, account, usage }: Reads): Fact[] {
  const facts: Fact[] = [];
  if (failed(account)) facts.push({ label: 'Account', value: `unavailable: ${account.error}` });
  const plan = (!failed(account) && account.account?.planType) || rateLimits.rateLimits.planType;
  if (plan) facts.push({ label: 'Plan', value: plan });
  if (!failed(account) && account.account?.workspaceName) facts.push({ label: 'Workspace', value: account.account.workspaceName });

  const buckets = Object.values(rateLimits.rateLimitsByLimitId ?? { default: rateLimits.rateLimits });
  for (const bucket of buckets) {
    const name = bucket.limitName ?? bucket.limitId ?? 'codex';
    for (const w of [bucket.primary, bucket.secondary]) {
      if (!w) continue;
      const window = (w.windowDurationMins && WINDOW_LABELS[w.windowDurationMins]) ?? `${w.windowDurationMins}-minute`;
      facts.push({ label: `${name} ${window}`, value: `${w.usedPercent}% used${w.resetsAt ? ` · resets ${resetTime(w.resetsAt)}` : ''}` });
    }
  }

  const { credits, individualLimit } = rateLimits.rateLimits;
  if (credits) facts.push({ label: 'Credits', value: creditsValue(credits) });
  if (individualLimit) facts.push({ label: 'Monthly credit limit', value: `${individualLimit.used} of ${individualLimit.limit} credits used` });
  if (rateLimits.rateLimitResetCredits) {
    facts.push({ label: 'Reset credits available', value: String(rateLimits.rateLimitResetCredits.availableCount) });
  }
  if (failed(usage)) facts.push({ label: 'Token activity', value: `unavailable: ${usage.error}` });
  else if (usage.summary?.lifetimeTokens !== undefined) {
    facts.push({ label: 'Lifetime tokens', value: usage.summary.lifetimeTokens.toLocaleString('en-US') });
  }
  return facts;
}

/**
 * Sends the rate-limit, account and token-usage reads in one app-server process. Only these read
 * methods are ever sent. The rate-limit read drives the device row, so its failure fails the read;
 * the other two are recorded as failed or timed out instead. Messages are newline-delimited JSON
 * without a `jsonrpc` field, and anything that is not a response to one of our ids is skipped.
 */
function readAccount(command: string[], codexHome: string, timeoutMs: number): Promise<Reads> {
  return new Promise((resolve, reject) => {
    const child = spawn(command[0], command.slice(1), { env: { ...process.env, CODEX_HOME: codexHome }, stdio: ['pipe', 'pipe', 'ignore'] });
    const send = (msg: object) => child.stdin.write(JSON.stringify(msg) + '\n');
    let rateLimits: RateLimitsResult | undefined;
    let account: AccountResult | Failed | undefined;
    let usage: UsageResult | Failed | undefined;
    let settled = false;
    const finish = (err: Error | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.stdin.end();
      child.kill();
      if (err) reject(err);
      else resolve({ rateLimits: rateLimits!, account: account!, usage: usage! });
    };
    /** Ends the read with whatever has arrived: the reading when the rate limits came back, else the error. */
    const stop = (err: Error, unanswered: string) => {
      if (!rateLimits) return finish(err);
      account ??= { error: unanswered };
      usage ??= { error: unanswered };
      finish(null);
    };
    const finishIfDone = () => {
      if (rateLimits && account && usage) finish(null);
    };
    const timer = setTimeout(() => stop(new Error(`codex app-server did not answer within ${timeoutMs / 1000}s`), 'timed out'), timeoutMs);

    child.on('error', (err: NodeJS.ErrnoException) =>
      finish(new Error(err.code === 'ENOENT' ? `${command[0]} not found on PATH` : err.message)),
    );
    child.on('exit', (code) => stop(new Error(`codex app-server exited before answering (exit ${code})`), 'exited before answering'));
    child.stdin.on('error', () => {}); // The exit handler reports a process that went away.

    let buffer = '';
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      buffer += chunk;
      let newline: number;
      while ((newline = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        if (!line) continue;
        let msg: { id?: unknown; result?: unknown; error?: { code: number; message: string } };
        try {
          msg = JSON.parse(line);
        } catch {
          continue;
        }
        if (msg.id === 1) {
          if (msg.error) return finish(new Error(msg.error.message));
          send({ method: 'initialized' });
          send({ id: 2, method: 'account/rateLimits/read', params: { excludeResetCreditDetails: true } });
          send({ id: 3, method: 'account/read', params: {} });
          send({ id: 4, method: 'account/usage/read', params: {} });
        } else if (msg.id === 2) {
          if (msg.error) return finish(new Error(msg.error.message));
          rateLimits = msg.result as RateLimitsResult;
          finishIfDone();
        } else if (msg.id === 3) {
          account = msg.error ? { error: msg.error.message } : (msg.result as AccountResult);
          finishIfDone();
        } else if (msg.id === 4) {
          usage = msg.error ? { error: msg.error.message } : (msg.result as UsageResult);
          finishIfDone();
        }
      }
    });

    send({ id: 1, method: 'initialize', params: { clientInfo: { name: 'trmnl-dash', version: '0.1.0' }, capabilities: null } });
  });
}

/** CODEX_HOME holds the sign-in, so each Codex home is its own account. */
export function codexSource(
  instance: DirInstance,
  { command = ['codex', 'app-server'], timeoutMs = 30_000 }: { command?: string[]; timeoutMs?: number } = {},
): Source {
  return {
    id: instance.id,
    provider: 'codex',
    label: instance.label,
    configDir: instance.configDir,
    fixHint: `Sign in with \`CODEX_HOME=${instance.configDir} codex login\` (tested with codex-cli 0.172.0).`,
    read: async () => {
      const reads = await readAccount(command, instance.configDir, timeoutMs);
      return {
        readings: [toReading(instance, reads.rateLimits)],
        capture: { summary: summarize(reads), raw: { rateLimits: reads.rateLimits, account: reads.account, usage: reads.usage } },
      };
    },
  };
}
