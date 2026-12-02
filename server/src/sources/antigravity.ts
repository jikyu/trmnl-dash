import { factTime } from '../capture.ts';
import { runProcess, type RunProcess } from '../process.ts';
import type { Fact } from '../types.ts';
import type { Reading, Source } from './index.ts';

type Bucket = { window?: string; remaining_fraction?: number; reset_time?: string };
type UsageData = { groups?: { name?: string; buckets?: Bucket[] }[] };
/** What `--output-format json` prints: the text report in `response`, the structured payload in `command.data`. */
type Envelope = { status?: string; response?: string; command?: { data?: unknown } };

const TIMEOUT_MS = 90_000;
const WINDOW_LABELS: Record<string, string> = { '5h': '5-hour', weekly: 'weekly' };

// agy 1.5.16 prints one tab-separated line per group and window, for example:
// Gemini Models	Five Hour Limit Remaining	100%	2026-11-26T12:59:02Z
const WINDOW_NAMES: Record<string, string> = {
  'Five Hour Limit Remaining': 'session',
  'Weekly Limit Remaining': 'weekly',
};

function parseReport(stdout: string): Reading[] {
  const groups = new Map<string, Reading>();
  for (const line of stdout.split('\n')) {
    const [group, label, remaining, reset] = line.split('\t').map((s) => s.trim());
    const window = WINDOW_NAMES[label];
    const percent = Number.parseFloat(remaining);
    if (!group || !window || !remaining?.endsWith('%') || Number.isNaN(percent)) continue;
    let reading = groups.get(group);
    if (!reading) {
      const slug = group.toLowerCase().match(/[a-z0-9]+/g)?.join('-') ?? 'group';
      // Short names fit two device columns: the Gemini group, and every other group.
      const name = /gemini/i.test(group) ? 'Agi Gemini' : 'Agi Other';
      reading = { provider: 'antigravity', key: `antigravity:${slug}`, name, windows: {} };
      groups.set(group, reading);
    }
    // An untouched window (100% remaining) reports either the Unix epoch or the read time plus the
    // window length as its reset, which moves on every run. It has no real reset yet.
    const resetsAt = percent < 100 && reset && !Number.isNaN(Date.parse(reset)) ? new Date(reset).toISOString() : undefined;
    reading.windows[window] = { usedPct: 100 - percent, ...(resetsAt ? { resetsAt } : {}) };
  }
  return [...groups.values()];
}

/** Runs one read-only slash command in print mode and returns its envelope. */
async function runCommand(run: RunProcess, command: string): Promise<Envelope> {
  const { code, stdout, stderr } = await run('agy', ['-p', command, '--output-format', 'json'], { env: process.env, timeoutMs: TIMEOUT_MS });
  const firstError = stderr.trim().split('\n')[0]?.slice(0, 200);
  if (code !== 0) throw new Error(firstError || `agy -p ${command} exited with code ${code}`);
  // Exit 0 with no output happens when agy cannot write to a non-TTY stdout.
  if (!stdout.trim()) throw new Error(firstError || `agy -p ${command} printed nothing`);
  let envelope: Envelope;
  try {
    envelope = JSON.parse(stdout);
  } catch {
    throw new Error(`agy -p ${command} did not print JSON`);
  }
  if (envelope.status !== 'SUCCESS') throw new Error(`agy -p ${command} answered with status ${envelope.status}`);
  return envelope;
}

function usageFacts(data: UsageData): Fact[] {
  return (data.groups ?? []).flatMap((group) =>
    (group.buckets ?? []).map((b) => {
      const used = Math.round((1 - (b.remaining_fraction ?? 1)) * 100);
      // An untouched bucket's reset moves with every run, so it is left out.
      const reset = used > 0 && b.reset_time ? ` · resets ${factTime(new Date(b.reset_time))}` : '';
      return { label: `${group.name} ${WINDOW_LABELS[b.window ?? ''] ?? b.window}`, value: `${used}% used${reset}` };
    }),
  );
}

export function antigravitySource({ run = runProcess }: { run?: RunProcess } = {}): Source {
  return {
    id: 'antigravity',
    provider: 'antigravity',
    label: 'Antigravity',
    fixHint: 'Run `agy` once to sign in (tested with Antigravity CLI 1.5.16).',
    read: async () => {
      // A running agy session does not refresh its quota, so every read starts a new process.
      const usage = await runCommand(run, '/usage');
      const readings = parseReport(usage.response ?? '');
      if (readings.length === 0) throw new Error('agy -p /usage printed no usage lines');
      const usageData = (usage.command?.data ?? {}) as UsageData;
      // A failed /credits read loses only the balance; the device rows still stand.
      let credits: Record<string, unknown>;
      let creditsFact: Fact;
      try {
        credits = ((await runCommand(run, '/credits')).command?.data ?? {}) as Record<string, unknown>;
        creditsFact = { label: 'AI credits', value: String(credits.remaining_credits ?? 'unknown') };
      } catch (err) {
        const error = err instanceof Error ? err.message : String(err);
        credits = { error };
        creditsFact = { label: 'AI credits', value: `unavailable: ${error}` };
      }
      return {
        readings,
        capture: { summary: [...usageFacts(usageData), creditsFact], raw: { usage: usageData, credits } },
      };
    },
  };
}
