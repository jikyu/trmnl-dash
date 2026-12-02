import type { ApiOrgInstance } from '../instances.ts';
import type { Keychain } from '../keychain.ts';
import { formatUsd } from '../summary.ts';
import type { FetchLike } from '../trmnl.ts';
import type { Fact } from '../types.ts';
import { adminKey, getJson, monthStartUtc, toCents } from './api-org.ts';
import type { Source } from './index.ts';

const API = 'https://api.openai.com/v1/organization';
const MAX_PAGES = 20;

type CostResult = { amount?: { value?: number }; line_item?: string | null };
type CostPage = { data?: { results?: CostResult[] }[]; has_more?: boolean; next_page?: string | null };
type SpendLimit = { threshold_amount?: number };

/**
 * Month-to-date spend from the Costs API in daily buckets, grouped by line item, plus the org's monthly
 * spend limit. OpenAI does not say how current its cost data is.
 */
export function openaiApiSource(
  instance: ApiOrgInstance,
  { keychain, fetch = (url, init) => globalThis.fetch(url, init), now = () => new Date() }: { keychain: Keychain; fetch?: FetchLike; now?: () => Date },
): Source {
  return {
    id: instance.id,
    provider: instance.provider,
    label: instance.label,
    fixHint: 'Create a new Admin key on platform.openai.com under Settings > Organization > Admin keys, then use Replace key on this card.',
    read: async () => {
      const key = await adminKey(keychain, instance.id);
      const headers = { authorization: `Bearer ${key}` };
      const startTime = String(monthStartUtc(now()).getTime() / 1000);
      const results: CostResult[] = [];
      const pages: CostPage[] = [];
      let page: string | undefined;
      for (let i = 0; i < MAX_PAGES; i++) {
        const url = new URL(`${API}/costs`);
        url.searchParams.set('start_time', startTime);
        url.searchParams.set('bucket_width', '1d');
        url.searchParams.set('group_by', 'line_item');
        url.searchParams.set('limit', '31');
        if (page) url.searchParams.set('page', page);
        const body = await getJson<CostPage>(fetch, 'OpenAI', url, headers, key);
        pages.push(body);
        for (const bucket of body.data ?? []) results.push(...(bucket.results ?? []));
        if (!body.has_more || !body.next_page) break;
        page = body.next_page;
      }

      // A missing spend limit loses only that figure; the spend still stands.
      let spendLimit: SpendLimit | { error: string };
      try {
        spendLimit = await getJson<SpendLimit>(fetch, 'OpenAI', new URL(`${API}/spend_limit`), headers, key);
      } catch (err) {
        spendLimit = { error: err instanceof Error ? err.message : String(err) };
      }

      const usd = toCents(results.reduce((sum, r) => sum + (r.amount?.value ?? 0), 0));
      const byLineItem = new Map<string, number>();
      for (const r of results) {
        const item = r.line_item ?? 'other';
        byLineItem.set(item, (byLineItem.get(item) ?? 0) + (r.amount?.value ?? 0));
      }
      const summary: Fact[] = [
        { label: 'This month', value: formatUsd(usd) },
        { label: 'Data as of', value: 'not stated; costs come in daily buckets' },
        ...('threshold_amount' in spendLimit && spendLimit.threshold_amount !== undefined
          ? [{ label: 'Monthly spend limit', value: formatUsd(spendLimit.threshold_amount / 100) }]
          : []),
        ...[...byLineItem].map(([item, value]) => ({ label: item, value: formatUsd(toCents(value)) })),
      ];
      return {
        readings: [{ provider: instance.provider, key: instance.id, name: instance.label, windows: {}, spend: { usd } }],
        capture: { summary, raw: { start_time: Number(startTime), costs: pages, spendLimit } },
      };
    },
  };
}
