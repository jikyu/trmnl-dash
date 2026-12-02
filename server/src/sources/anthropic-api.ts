import { factTime } from '../capture.ts';
import type { ApiOrgInstance } from '../instances.ts';
import { formatUsd } from '../summary.ts';
import { defaultFetch } from '../trmnl.ts';
import type { Fact } from '../types.ts';
import { adminKey, getJson, monthStartUtc, roundToCents, sumBy, type ApiDeps } from './api-org.ts';
import type { Source } from './index.ts';

const COST_URL = 'https://api.anthropic.com/v1/organizations/analytics/cost';
const MAX_PAGES = 20;

type CostRow = { group?: { model?: string | null }; cost?: { amount?: string } };
type CostPage = { data?: CostRow[]; has_more?: boolean; next_page?: string | null; data_refreshed_at?: string | null };

/**
 * Month-to-date spend from the beta Usage and Cost Analytics cost read, grouped by model with no time
 * buckets, so each row is one model's total for the month. Amounts are decimal strings in cents, after
 * discounts and before credits are applied.
 */
export function anthropicApiSource(
  instance: ApiOrgInstance,
  { keychain, fetch = defaultFetch, now = () => new Date() }: ApiDeps,
): Source {
  return {
    id: instance.id,
    provider: instance.provider,
    label: instance.label,
    fixHint: 'Create a new Admin key in the Claude Console under Settings > Admin keys, then use Replace key on this card.',
    read: async () => {
      const key = await adminKey(keychain, instance.id);
      const headers = { 'x-api-key': key, 'anthropic-version': '2026-10-21', 'anthropic-beta': 'analytics-usage-cost-2026-08-24' };
      const startingAt = monthStartUtc(now()).toISOString().replace('.000Z', 'Z');
      const rows: CostRow[] = [];
      let refreshedAt: string | undefined;
      let page: string | undefined;
      for (let i = 0; i < MAX_PAGES; i++) {
        const url = new URL(COST_URL);
        url.searchParams.set('starting_at', startingAt);
        url.searchParams.append('group_by[]', 'model');
        url.searchParams.set('limit', '1000');
        if (page) url.searchParams.set('page', page);
        const body = await getJson<CostPage>(fetch, 'Anthropic', url, headers, key);
        rows.push(...(body.data ?? []));
        refreshedAt ??= body.data_refreshed_at ?? undefined;
        if (!body.has_more || !body.next_page) break;
        page = body.next_page;
      }

      const cents = (row: CostRow) => Number(row.cost?.amount ?? 0);
      const usd = roundToCents(rows.reduce((sum, row) => sum + cents(row), 0) / 100);
      const byModel = sumBy(rows, (row) => row.group?.model, cents);
      const summary: Fact[] = [
        { label: 'This month', value: formatUsd(usd) },
        { label: 'Data as of', value: refreshedAt ? factTime(new Date(refreshedAt)) : 'no data yet this month' },
        ...[...byModel].map(([model, c]) => ({ label: model, value: formatUsd(roundToCents(c / 100)) })),
      ];
      return {
        readings: [{ provider: instance.provider, key: instance.id, name: instance.label, windows: {}, spend: { usd, ...(refreshedAt ? { asOf: refreshedAt } : {}) } }],
        capture: { summary, raw: { starting_at: startingAt, data_refreshed_at: refreshedAt ?? null, data: rows } },
      };
    },
  };
}
