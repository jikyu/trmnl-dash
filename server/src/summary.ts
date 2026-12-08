import type { ProviderUsage, Window } from './types.ts';

/** The screen's two-column grid has room for six rows. */
export const MAX_ROWS = 6;

export type Row = {
  name: string;
  session?: number;
  session_reset?: string;
  weekly?: number;
  weekly_reset?: string;
  /** Month-to-date spend for an API org, such as `$42.10`. */
  spend?: string;
};

export type Summary = {
  providers: Row[];
  /** The title-bar time, such as `Nov 26 18:40`. */
  updated: string;
  /** The serialized rows without `updated`, which changes on every build. Equal keys mean nothing to redraw. */
  providersKey: string;
};

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_MS = 24 * 60 * 60 * 1000;

const pad = (n: number) => String(n).padStart(2, '0');
/** Dollars to two decimals, such as `$42.10`. */
export const formatUsd = (usd: number) => `$${usd.toFixed(2)}`;
export const clock = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

function formatReset(resetsAt: Date, now: Date): string {
  return resetsAt.getTime() - now.getTime() <= DAY_MS ? clock(resetsAt) : WEEKDAYS[resetsAt.getDay()];
}

function windowValues(window: Window, now: Date): [number, string] {
  if (window.resetsAt) {
    const resetsAt = new Date(window.resetsAt);
    if (resetsAt <= now) return [0, ''];
    return [percent(window.usedPct), formatReset(resetsAt, now)];
  }
  return [percent(window.usedPct), ''];
}

function percent(usedPct: number): number {
  return Math.min(100, Math.max(0, Math.round(usedPct)));
}

function row(reading: ProviderUsage, now: Date): Row {
  const out: Row = { name: reading.name };
  const { session, weekly } = reading.windows;
  if (session) [out.session, out.session_reset] = windowValues(session, now);
  if (weekly) [out.weekly, out.weekly_reset] = windowValues(weekly, now);
  if (reading.spend) out.spend = formatUsd(reading.spend.usd);
  return out;
}

export function buildSummary(readings: ProviderUsage[], now: Date): Summary {
  const providers = readings.slice(0, MAX_ROWS).map((r) => row(r, now));
  const updated = `${MONTHS[now.getMonth()]} ${now.getDate()} ${clock(now)}`;
  return { providers, updated, providersKey: JSON.stringify(providers) };
}
