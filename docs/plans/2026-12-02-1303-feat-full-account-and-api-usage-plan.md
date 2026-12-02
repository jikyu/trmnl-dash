---
title: Full Account and API Usage - Plan
type: feat
date: 2026-12-02
topic: full-account-and-api-usage
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-brainstorm
execution: code
---

# Full Account and API Usage - Plan

## Goal Capsule

- **Objective:** The person can see, in one local dashboard, everything their Claude, ChatGPT (through Codex) and Google AI subscriptions and their Anthropic and OpenAI API orgs report about usage, credits and spend, and their TRMNL device adds month-to-date API spend beside today's subscription rows.
- **Means:** fuller reads from the unmodified `claude`, `codex app-server` and `agy` CLIs; read-only Admin API reads for API orgs, with Admin keys kept in the macOS Keychain; a dashboard debug view; and a sixth device row.
- **Product authority:** this Product Contract amends the proof-of-concept plan, `docs/plans/2026-11-26-1310-feat-trmnl-dash-poc-plan.md`, and the `CLAUDE.md` guardrails. Where they conflict, this plan wins. Changes to Existing Contracts lists the known conflicts. Everything else in that plan still holds. Gemini API spend is not active scope.
- **Execution profile:** one pull request on the working branch, with one commit per unit, built in U-ID order (U1 through U9). U1 needs the person's device, U3 to U5 their signed-in CLIs, and U7 their Admin keys.
- **Who finishes:** the implementer builds every unit. The person pastes the updated markup into the TRMNL private plugin, creates an Anthropic and an OpenAI Admin key, adds each API org in the dashboard, and confirms the device shows the push.
- **Stop conditions:** stop and ask when six rows or the spend row do not fit the Full layout (U1). Also stop and ask when real CLI or API output contradicts a KTD's field mapping in a way that changes the payload, when reading a Keychain item prompts on every poll, or when a read would need a method that changes account state (R4).
- **Open blockers:** none.

---

## Product Contract

### Summary

TRMNL Dash captures all the usage, credit and spend data each provider gives it legitimately, and shows all of it in a new dashboard debug view. Subscriptions keep coming only from the official CLIs, now read in full. Anthropic and OpenAI API orgs are new sources, read with Admin keys stored in the macOS Keychain. The device keeps today's subscription rows and adds one month-to-date spend row per API org, in up to six rows.

### Problem Frame

The person pays for Claude, ChatGPT and Google AI subscriptions, plus pay-as-you-go Anthropic and OpenAI API orgs. TRMNL Dash today reads one percentage per subscription window and drops everything else each CLI prints. That includes Claude's per-model weekly limits, Codex's credit balance and extra buckets, and Antigravity's AI credits. API spend lives in two more web consoles. Seeing the whole position means opening five places.

Research on 2026-12-02 set the boundaries:

- No provider offers a public API for subscription usage. Each CLI reports more than TRMNL Dash reads.
- Each CLI's sign-in token unlocks private usage endpoints with more detail. Anthropic's and Google's terms forbid third-party tools from using those tokens. Google's clause was read only through a summary, not verbatim.
- Anthropic and OpenAI expose API spend only to org-level Admin keys. Anthropic documents that its Admin keys cannot be scoped. A third-party source reports that OpenAI's dashboard can make a read-only Admin key.
- No provider exposes a prepaid API credit balance through any API.

### Key Decisions

- **Capture everything; the device shows only the critical part.** The debug view is where full detail lives, and the device stays a glance. Governs R11–R17.
- **Subscriptions come only from what the unmodified CLIs print, never from their sign-in tokens or private endpoints.** Claude's usage-credit balance and spend, and Antigravity's plan name, stay unavailable unless a CLI prints them. (session-settled: user-approved — chosen over reading each CLI's stored OAuth token to call private usage endpoints: Anthropic's and Google's terms forbid it, Google can suspend access, and the endpoints change without notice.) Governs R1–R4.
- **TRMNL Dash accepts any Admin key the person pastes and enforces neither scope nor expiry.** The person owns rotation and accepts the blast radius in Dependencies / Assumptions. (session-settled: user-directed — chosen over requiring a read-only OpenAI Admin key and an Anthropic Admin key with an expiry date: simpler to set up.) Governs R5, R10.
- **Admin keys live in the macOS Keychain, so TRMNL Dash becomes Mac-only.** A key that can manage an org is far more dangerous than the webhook URL, so it stays out of `server/data/`. Governs R8, R18.
- **API orgs show spend only, with no "left".** Without a balance API, any "left" figure would be invented or drift. (session-settled: user-directed — chosen over a monthly budget the person sets and the provider's own spend limit: neither tracks a prepaid balance.) Governs R6, R15.
- **Gemini API spend is deferred.** (session-settled: user-directed — chosen over including it via a Google Cloud billing export: it needs `gcloud`, a service account and data up to a day late.)
- **The debug view is a hybrid: a short curated summary above the full raw capture.** (session-settled: user-directed — chosen over raw capture only and curated fields only: readable at a glance without losing fields when a CLI's output changes.) Governs R11, R12.
- **Each device row follows a built-in rule, not fields the person picks.** (session-settled: user-approved — chosen over per-source field checkboxes, the metrics closest to their limit, and rows shown only past a threshold: no settings to maintain.) Governs R14, R15.
- **Subscription rows on the device stay exactly as today.** (session-settled: user-directed — chosen over two bars showing each window's tightest limit and over one bar for the single tightest limit.) Governs R14.
- **The device holds six rows.** (session-settled: user-approved — chosen over one combined API row and over putting API rows ahead of subscriptions: the two-column grid has a sixth slot.) Governs R16.

### What Flows Where

```mermaid
flowchart TB
  CL[claude -p /usage and claude auth status] --> CAP[Capture per source]
  CX[codex app-server account reads] --> CAP
  AG[agy -p /usage and /credits] --> CAP
  KC[(macOS Keychain: Admin keys)] --> API[Anthropic and OpenAI Admin API reads]
  API --> CAP
  CAP -->|everything, minus secrets and session ids| DBG[Dashboard debug view]
  CAP -->|today's subscription rows plus API spend rows| DEV[TRMNL payload and device]
```

### Requirements

**Subscription capture**

- R1. Each Claude Code source captures the full report `claude -p /usage` prints, including per-model weekly lines such as `Current week (Fable)`, and the plan type `claude auth status` reports for its config dir.
- R2. Each Codex source captures what `codex app-server` reports about the account: plan type, workspace name, every rate-limit bucket, the purchased-credit balance, any per-user spend-control limit, available reset credits and token activity.
- R3. The Antigravity source captures every model group's limits and the AI-credit balance that `agy` reports.

**Read-only capture**

- R4. Capture never changes account state. TRMNL Dash never calls `codex app-server`'s `account/rateLimitResetCredit/consume`, which spends a reset credit, or its `account/sendAddCreditsNudgeEmail`, which emails the workspace owner. It runs no CLI command that edits settings and calls only read endpoints of an Admin API.

**API org sources**

- R5. The person can add an Anthropic API org or an OpenAI API org as a source by entering a label and pasting its Admin key. Anthropic API and OpenAI API are new providers. Each org is its own source, so one provider can have several.
- R6. Each API org source captures its month-to-date spend, plus whatever else its provider's usage, cost and limit reads return, such as spend by model and OpenAI's monthly spend limit.
- R7. Each API org reading records how current the provider's data is, because spend can lag by hours to a day.

**Admin keys**

- R8. Admin keys are stored only in the macOS Keychain. A key never appears in `server/data/`, logs, API responses, the debug view or the TRMNL payload.
- R9. The dashboard shows only whether a key is set and lets the person replace it. Removing an API org source deletes its Keychain item.
- R10. When a provider rejects a key, that source's read fails under the proof-of-concept rule that keeps the last good reading (POC R9). The source then shows a fix hint naming where to create a new Admin key.

**Dashboard debug view**

- R11. The dashboard has a debug view. For each source it shows a short curated summary above that source's full raw capture, each stamped with when it was read. The summary covers plan, each limit with its used percentage and reset, any credit or balance figure, and month-to-date spend, wherever the source reports them.
- R12. The raw capture holds the usage-bearing part of what each source returned. Session ids, tokens and credential fields are dropped before anything is stored.
- R13. Account identity, such as email, org name and workspace name, may appear in the debug view but never in the TRMNL payload.

**Device**

- R14. Subscription rows on the device stay exactly as today, with the same rows, bars and names.
- R15. Each API org adds one device row showing its month-to-date spend in dollars, with no bar and no "left". The figure is spend as the provider reports it. Anthropic's cost figures are before credits are applied, so they may not match what the person is billed.
- R16. The device holds up to six rows. API org rows come after subscription rows. Past six, the proof-of-concept rule of keeping rows in source order applies, and the person turns sources off to choose.
- R17. A changed spend figure counts as a changed row for the proof-of-concept push-on-change rule (POC R3). The 5 KB limit (POC R2) still applies.

**Guardrails and docs**

- R18. `CLAUDE.md`'s guardrails and `README.md` are rewritten to say four things:
  - subscriptions come from the unmodified CLIs only, never their tokens;
  - API orgs come from provider Admin APIs, with keys in the Keychain;
  - the webhook URL and the Admin keys are the secrets;
  - TRMNL Dash runs on macOS only.

### Changes to Existing Contracts

These items in the proof-of-concept plan and `CLAUDE.md` change. Every other requirement and KTD in the proof-of-concept plan stands.

- POC R1's limit of at most five rows becomes six (R16). POC R1's rows also carried only session and weekly percentages, and a dollar spend row is new (R15). The data model and the Interface Contracts' providers grow to match (R5, R15).
- POC R12 and R16 define a source as a Claude config dir, a Codex home or Antigravity, and the Add a source form offers only those three. API orgs are a new kind of source (R5).
- POC R17 says adding or removing a source changes only `instances.json` and its switch. API org sources also write and delete a Keychain item (R8, R9).
- POC R8, under which TRMNL Dash never reads or stores a provider token or calls a provider HTTP API, still holds for subscriptions. It no longer holds for API orgs (R5–R10).
- POC R11, "the TRMNL webhook URL is the one secret", now includes Admin keys, which live in the Keychain (R8).
- POC Scope Boundaries leave out Claude's per-model weekly lines and Codex's `rateLimitsByLimitId`. Both stay off the device (R14), and the debug view now captures them (R1, R2).
- The POC Definition of Done says no provider token or provider HTTP call appears in code. Provider HTTP calls are now allowed for API orgs only (R5–R10), and no provider token appears in code, logs, responses or tests.
- The `CLAUDE.md` guardrails on official CLIs and on the one secret, and the `README.md` line about managing "agent connections and authentication", are rewritten (R18).

### Key Flows

- F1. Add an API org
  - **Trigger:** The person picks Anthropic API or OpenAI API in the Sources page's Add a source form.
  - **Steps:** they enter a label and paste an Admin key. The key goes to the Keychain, and the server reads the org once. The new card shows status and month-to-date spend, and the debug view shows the capture.
  - **Outcome:** the next push carries a spend row for the org.
  - **Covered by:** R5, R6, R8, R9, R15

### Acceptance Examples

- AE1. Covers R14, R15, R16. **Given** these sources are on: Claude work, Codex, Antigravity with two model groups, an Anthropic org labeled "Anthropic" and an OpenAI org labeled "OpenAI". **When** the summary is built. **Then** the device shows six rows: the four subscription rows as today, then "Anthropic" and "OpenAI", each with month-to-date spend and no bar.
- AE2. Covers R16. **Given** sources that would make seven rows. **When** the summary is built. **Then** the last row in source order is left out.
- AE3. Covers R10. **Given** an OpenAI org read $18.40 at 09:00. **When** its key is revoked and the 09:10 read is rejected. **Then** the device still shows $18.40. The card shows the read failed, with the fix hint for creating a new Admin key, and no key text appears anywhere.
- AE4. Covers R8, R9. **Given** an API org source with a stored key. **When** the person removes the source. **Then** its Keychain item is deleted, and no file under `server/data/` ever held the key.
- AE5. Covers R12, R13. **Given** a Codex capture that includes the account email and workspace name. **When** the debug view and `GET /api/trmnl/preview` are both read. **Then** the debug view may show them, but the preview payload has no email, org name or workspace name, and neither shows a session id or token.
- AE6. Covers R17. **Given** the OpenAI org's spend moved from $18.40 to $19.10 and nothing else changed. **When** the scheduler ticks. **Then** it pushes.

### Scope Boundaries

Deferred for later:

- Gemini API spend, through a Google Cloud billing export or budget notifications.
- Any "left" figure for API orgs: a budget the person sets, or the provider's spend limit drawn as a bar.
- Putting new subscription detail on the device, such as credit balances or per-model limits.
- Admin key expiry, rotation reminders and least-privilege keys.
- Moving the webhook URL into the Keychain.

Considered and not built:

- Showing $0.00 for an API org whose last good reading is from an earlier month. A failing source already keeps its last values under POC R9, and the dashboard shows the failure. Revisit if month-boundary failures turn out to be common.
- Checking an Admin key's prefix when it is pasted. The first read reports a wrong key, and a prefix check would reject keys if a provider changes its format.
- Keeping Admin keys in server memory between polls. Reading the Keychain on each poll is cheap and keeps one place that holds the key.
- Retrying a failed API read before the next tick. The next tick retries, matching the push client (POC KTD5).
- Deleting the new Keychain item when the `instances.json` write fails while adding an API org. The person sees the 500 at once, and a retry with the same label overwrites the item. Revisit if orphaned items turn up.

Outside this product's identity:

- Reading any CLI's sign-in token or calling a private subscription endpoint.
- A prepaid API credit balance, which no provider exposes through an API.
- Enterprise-only APIs, such as Anthropic's Enterprise Analytics and Spend Limits APIs, and ChatGPT's Enterprise Admin API.
- Operating systems other than macOS.

### Dependencies / Assumptions

- The person is an admin of the Anthropic org and an owner of the OpenAI org, so they can create Admin keys. An individual Anthropic Console account must first set up an organization.
- **Accepted risk of a leaked Admin key** (Key Decisions):
  - **Anthropic:** someone could invite members who can create API keys and spend credits, change roles, and disable keys.
  - **OpenAI:** someone could mint API keys and delete the spend limit.
- Several reads rely on CLI output with no published contract:
  - the text lines of `claude -p /usage`;
  - the `subscriptionType` and `planTier` fields of `claude auth status --json`;
  - `agy -p /usage` and `agy -p /credits` with `--output-format json`, whose shape changed between `agy` 1.5.18 and 1.5.21.

  A format change shows up as a failed read (POC R9) and still appears in the raw capture.
- Assumed: the main value is one place to see everything, not a specific decision the numbers drive. The person named no past decision when asked.

### Outstanding Questions

Resolve Before Planning: none.

Planning answered the questions this section deferred to it in KTD3 through KTD13 and U1, except the two that need real output. Deferred to Implementation:

- Do six rows and the spend row fit the Full layout? U1 checks on the device and stops to ask if they do not.
- What are the exact request parameters and response field names for Anthropic's analytics cost read and OpenAI's costs read? U7 confirms them from each API reference and one real read before writing a parser.
- Does `agy -p /usage --output-format json` carry the same text in `response` that text mode prints, on `agy` 1.5.21? U5 confirms it from a real run.
- Does reading a Keychain item that `security` created ever prompt? U6 confirms it with a test item before relying on it.
- Does `claude -p /usage` print a 5-hour line while a Max plan's 5-hour window is active? U3 records it from real output. If it never does, ask the person before reviving the statusLine forwarder that the proof-of-concept plan rejected.

### Sources / Research

- Proof-of-concept plan: `docs/plans/2026-11-26-1310-feat-trmnl-dash-poc-plan.md`.
- **Anthropic:**
  - [Usage and Cost Analytics API](https://platform.claude.com/docs/en/manage-claude/usage-cost-analytics-api)
  - [Usage and Cost API](https://platform.claude.com/docs/en/manage-claude/usage-cost-api)
  - [Admin API keys](https://platform.claude.com/docs/en/manage-claude/admin-api-keys)
  - [Admin API](https://platform.claude.com/docs/en/manage-claude/admin-api)
  - [Claude Code status line](https://code.claude.com/docs/en/statusline)
  - [Claude Code costs](https://code.claude.com/docs/en/costs)
  - [Claude Code legal and compliance](https://code.claude.com/docs/en/legal-and-compliance)
  - [Consumer Terms](https://www.anthropic.com/legal/consumer-terms)
- **OpenAI:**
  - [Codex app-server](https://learn.chatgpt.com/docs/app-server)
  - [Admin API usage reference](https://developers.openai.com/api/reference/resources/admin/subresources/organization/subresources/usage)
  - [Admin API spend limit reference](https://developers.openai.com/api/reference/resources/admin/subresources/organization/subresources/spend_limit)
  - [Admin APIs guide](https://developers.openai.com/api/docs/guides/admin-apis)
  - [Codex credits help article](https://help.openai.com/en/articles/12642688)
- **Google:**
  - [Antigravity `/usage` command](https://antigravity.google/docs/cli/commands/usage)
  - [Antigravity `/credits` command](https://antigravity.google/docs/cli/commands/credits)
  - [Antigravity status line](https://antigravity.google/docs/cli/statusline)
  - [Antigravity terms](https://antigravity.google/terms)
  - [Antigravity CLI issue 1801](https://github.com/google-antigravity/antigravity-cli/issues/1801)
  - [AI Studio billing](https://aistudio.google.com/docs/billing)
- Installed CLIs on 2026-12-02: Claude Code 2.1.334, codex-cli 0.172.0, `agy` 1.5.21.

---

## Planning Contract

**Product Contract preservation:** restructured, with no change to scope or to any R-ID. KTD3 to KTD13 and U1 answer the questions the brainstorm deferred to planning. Scope Boundaries gains a "Considered and not built" list.

### Key Technical Decisions

- KTD1. **Each read returns readings plus one capture per source.** A capture has a curated summary, which is a list of label and value facts the source builds, and the raw usage-bearing payload. The registry keeps the last good capture, just as it keeps readings (POC R9). A failed read keeps the old capture, marked with the failure. Readings still drive the device, and captures drive only the debug view. Governs R11, R12.
- KTD2. **Raw capture is an allowlist at the envelope, then one shared redaction pass.**
  - Each source keeps only the usage-bearing part of what it read. For Claude that is the `result` text and allowlisted `claude auth status` fields. For Codex it is the three JSON-RPC results. For `agy` it is `command.data`. For the API orgs it is the response bodies.
  - A shared redaction pass then drops any object key whose name matches token, secret, password, credential, cookie, session, API key or authorization, at any depth, unless its value is a number or a boolean. No secret is a number, and the exception keeps token counts such as Codex's `lifetimeTokens` that R2 asks for.
  - The pass is the guard for fields a future CLI version adds. Envelope selection alone covers today's shapes.

  Governs R12, R13.
- KTD3. **Claude adds `claude auth status --json` and keeps `-p /usage` unchanged.**
  - **Second run:** the source runs `claude auth status --json` with the same environment rule as POC KTD2, so the default `~/.claude` runs with `CLAUDE_CONFIG_DIR` unset. It keeps only `authMethod`, `subscriptionType`, `planTier`, `orgName` and `email`.
  - **Summary:** facts come from every line shaped `Current <window> (<scope>): N% used · resets <when> (<zone>)`. The device reading still uses only the all-models weekly line (R14).
  - **Failure handling:** if `auth status` fails, the summary leaves out plan details and records why. The device reading is unaffected.
  - **5-hour line:** if `/usage` prints one, it appears in the capture automatically, and device rows do not change (R14). If `/usage` never prints it while a 5-hour window is active, the window is missing from the device and the debug view alike. U3 records which case holds, and asks the person before reviving the statusLine forwarder.

  Governs R1, R14.
- KTD4. **One `codex app-server` process per read sends three reads after `initialized`.**
  - **The reads:** `account/rateLimits/read` with `excludeResetCreditDetails: true`, which still returns `availableCount`; `account/read`, without asking for a token refresh; and `account/usage/read`. Each response is matched by `id`, as in POC KTD1.
  - **Failure handling:** the rate-limit response is required and drives the device reading as today. A failed account or usage read is recorded in the capture and does not fail the source. The 30-second timeout covers all three reads. When it fires after the rate-limit response has arrived, the read settles with that reading, records each unanswered read as timed out, and kills the process.
  - **Methods the source never sends:** only these four methods are sent, so `account/rateLimitResetCredit/consume` and `account/sendAddCreditsNudgeEmail` cannot be.

  Governs R2, R4.
- KTD5. **Antigravity switches both reads to `--output-format json` and leaves the row parser alone.**
  - **`/usage`:** `agy -p /usage --output-format json` returns an envelope whose `response` string holds the same tab-separated report as text mode. The existing parser (POC KTD3) builds device rows from that string, so rows, names and keys do not change. `command.data` becomes the raw capture.
  - **`/credits`:** a second run, `agy -p /credits --output-format json`, adds `remaining_credits`. A failure there is recorded in the capture and does not fail the source.
  - **Failure handling:** an envelope that is not JSON, or one whose `status` is not `SUCCESS`, fails the read.

  Governs R3, R14.
- KTD6. **Admin keys live in the login keychain, written and read through `/usr/bin/security`.**
  - **Item:** each key is one generic password item. The service is `trmnl-dash` and the account is the source id.
  - **Writes:** the server starts `security -i` and sends the `add-generic-password -U` command on stdin, so a key never appears in a process argument list.
  - **Key check:** a key must match `^[A-Za-z0-9_-]+$` before it is written. Anything else is refused with 400, which also keeps the stdin command from being broken by the key text.
  - **Reads:** `find-generic-password -w` runs on every poll. `security` trusts the items it created, so a read does not prompt. U6 confirms this.
  - **Delete and check:** `delete-generic-password` removes an item, and treats an item that is already gone as success. `find-generic-password` without `-w` checks whether a key is set.
  - **Path:** the absolute path avoids a `security` earlier on `PATH`.

  Chosen over `keytar`, which is archived and needs a native build, and over `@napi-rs/keyring`, a new dependency. `security` ships with macOS. Governs R8, R9.
- KTD7. **API orgs are two new providers whose instances hold no secret.**
  - **Providers and order:** `PROVIDERS` grows to `claude`, `codex`, `antigravity`, `anthropic-api`, `openai-api`. Its order is the device row order (R16).
  - **Ids:** an API org instance is `{ id, provider, label }`. Its id follows POC KTD9's rule, dropping a leading `anthropic` or `openai` word and then a leading `api` word. "Anthropic API" gives `anthropic-api:default`.
  - **Adding:** validate the label, the key's character set and any 409 conflict, then write the Keychain item, then `instances.json`. A conflict never touches an existing key. If the `instances.json` write fails, the response is 500 and the item stays; a retry with the same label overwrites it through `-U`.
  - **Removing:** delete the Keychain item, then the instance. If the Keychain delete fails, the response is 500 and the source stays, so the person can retry.
  - **Replacing a key:** `PUT /api/sources/:id/key` sets a new key and reads the source once.
  - **Key status:** `GET /api/sources` adds `hasKey` for API org sources.

  Governs R5, R8, R9, R16.
- KTD8. **Anthropic month-to-date spend comes from the beta Usage and Cost Analytics cost read.**
  - **Request:** `GET https://api.anthropic.com/v1/organizations/analytics/cost`, sent with `x-api-key`, `anthropic-version` and the `analytics-usage-cost-2026-08-24` beta header.
  - **Range and grouping:** from the start of the current UTC month (KTD11) to now, grouped by model, as a single total. The source follows pagination.
  - **Result:** spend is the sum of the amounts, converted from cents to dollars. The response's `data_refreshed_at` becomes the reading's as-of time (R7), and the summary shows it as "Data as of <time>".

  Chosen over the legacy daily `cost_report`, whose latest day is incomplete and which reports no freshness. Governs R6, R7, R15.
- KTD9. **OpenAI month-to-date spend comes from the Costs API.**
  - **Request:** `GET https://api.openai.com/v1/organization/costs` with daily buckets from the start of the current UTC month, grouped by `line_item`. The source follows `next_page`.
  - **Result:** spend is the sum of `amount.value`.
  - **Spend limit:** `GET /v1/organization/spend_limit` adds the monthly limit to the capture. A failure there does not fail the source.
  - **Freshness:** OpenAI does not document how current costs are, so the summary says the data comes in daily buckets with no stated freshness, instead of inventing a time (R7).

  Governs R6, R7, R15.
- KTD10. **API reads use fixed hosts, a 30-second timeout and no retry.**
  - **Rejected key:** a 401 or 403 fails the read with "`<provider>` rejected the Admin key (`<status>`)". The fix hint names where that provider's console creates Admin keys (R10).
  - **Other failures:** a 429, any other status, or a network error fails the read, and the next tick tries again.
  - **Error text:** errors carry only status codes and the providers' error messages, never request headers. Any occurrence of the key in a provider's message is replaced before the error is stored.

  Governs R4, R10.
- KTD11. **"Month-to-date" means the current UTC calendar month.** Both providers bucket costs by UTC day, so a local-month boundary would split a bucket. The device row reads "This month". Governs R6, R15.
- KTD12. **API orgs are read on every tick with the other sources.** Data lags by hours, but a 10-minute tick is two requests per org, far under Anthropic's 60 requests per minute per org. A separate cadence would add scheduler state for no visible gain. Governs R17.
- KTD13. **The payload row gains a `spend` string, and the row cap becomes six.**
  - **The `spend` field:** an API org row is `{ name, spend }`, where `spend` is dollars to two decimals, such as `$42.10`. It has no session or weekly keys.
  - **Markup:** `trmnl/full.liquid` draws a value and a "This month" label when `p.spend` is set.
  - **Row cap:** `MAX_ROWS` becomes 6.
  - **Changes:** spend is part of the serialized rows, so the existing comparison of `providersKey` treats a changed figure as a change (POC KTD4).

  Governs R15, R16, R17.
- KTD14. **The debug view reads one new route, `GET /api/debug`, and lives on a new Debug tab.**
  - **Route:** it returns, for each source, the id, label, provider, on/off state, status, the time of the last read and of the capture, the summary facts and the raw capture.
  - **Page:** each source gets a shadcn Card. The summary sits on top, and the raw capture is shown as formatted JSON only after a Button toggles it.
  - **No new dependency:** this adds no shadcn component, so no new npm dependency comes with it.

  Governs R11. The page uses shadcn defaults per POC R15.
- KTD15. **Tests follow POC KTD7.**
  - **Fakes:** readers take an injected process runner, `fetch` and Keychain, so tests never touch a real CLI, provider or keychain.
  - **Fixtures:** they are recorded from real output and scrubbed of account ids, emails, org and workspace names, credit balances and dollar amounts before they are committed.

### High-Level Technical Design

Components and data flow:

```mermaid
flowchart TB
  subgraph Sources
    CS[claude source: -p /usage + auth status]
    XS[codex source: app-server, three reads]
    GS[antigravity source: /usage + /credits JSON]
    AS[anthropic-api source]
    OS[openai-api source]
  end
  KC[(login keychain via /usr/bin/security)] --> AS
  KC --> OS
  AS -->|HTTPS GET| AAPI[api.anthropic.com analytics cost]
  OS -->|HTTPS GET| OAPI[api.openai.com costs + spend_limit]
  CS & XS & GS & AS & OS -->|readings + capture| RED[redact]
  RED --> REG[SourceRegistry: last good readings and captures]
  REG -->|captures| DBG[GET /api/debug -> Debug tab]
  REG -->|enabled readings| SUM[buildSummary: up to 6 rows, spend rows]
  SUM --> TR[TrmnlClient push-on-change] --> DEV[TRMNL device]
```

Adding an API org (KTD7):

```mermaid
sequenceDiagram
  participant W as Dashboard
  participant S as Server
  participant K as Keychain
  participant P as Provider API
  W->>S: POST /api/sources {provider, label, adminKey}
  S->>S: validate label, key characters, id and 409
  S->>K: security -i, add-generic-password -U (key on stdin)
  S->>S: write instances.json
  S->>K: find-generic-password -w
  S->>P: GET cost read
  P-->>S: spend and freshness
  S-->>W: 201 status with hasKey and the first reading
```

Codex read (KTD4):

```mermaid
sequenceDiagram
  participant S as codex source
  participant C as codex app-server
  S->>C: initialize, then initialized
  S->>C: id 2 account/rateLimits/read
  S->>C: id 3 account/read
  S->>C: id 4 account/usage/read
  C-->>S: responses by id, notifications skipped
  S->>C: close stdin once all three answer or the timeout fires
```

### Assumptions

Scoping confirmation was skipped for this run, so these are inferred bets that nobody confirmed:

- Spend shows cents, such as `$42.10`, because AE3 and AE6 use cents.
- Among API org rows, all Anthropic orgs come before all OpenAI orgs, each in the order added, following `PROVIDERS` order.
- A failed secondary read does not fail a source's device reading. The secondary reads are `claude auth status`, Codex's account and usage reads, `agy /credits` and OpenAI's spend limit.
- The person can create Admin keys for real-output checks in U7. Without them, U7 builds from the documented response examples, and its verification waits for a key.

### Risks & Dependencies

| Risk | Mitigation |
|---|---|
| `agy` JSON and `claude auth status` fields are undocumented and have changed between releases | Device rows still come from the text the CLIs already print (KTD3, KTD5). A shape change fails the read under POC R9 and stays visible in the raw capture |
| Anthropic's analytics cost read is beta and may change | It is pinned to its beta header. A change fails the read with the provider's message (KTD10) |
| A leaked full Admin key can manage the org (Dependencies / Assumptions) | The key stays in the Keychain, never in argv, files, logs or responses (KTD6, R8). Least-privilege keys are deferred |
| A Keychain read could prompt on every poll | U6 confirms no prompt before relying on it, and a prompt is a stop condition |
| Six rows may not fit the Full layout | U1 checks on the device first, and a misfit is a stop condition |
| `security` trusts the items it created, so any process running as the person can read an Admin key while the login keychain is unlocked | Open, for the person to weigh: the Keychain keeps keys out of files, backups and the repo, but not away from code running as the person. Per-app access would need a signed helper, which is out of scope. U6's hand check shows the behavior |

### System-Wide Impact

- **Secrets:** Admin keys join the webhook URL as secrets, which changes the `CLAUDE.md` guardrails (R18).
- **Platform:** TRMNL Dash becomes Mac-only, because of the Keychain.
- **Existing device rows:** they do not change (R14). Only API org rows and the sixth slot are new.
- **Read cost:** each tick now runs two `claude` processes per installation, one longer `codex app-server` session per home, two `agy` runs, and HTTPS reads per API org. Each source is still read one at a time.

---

## Implementation Units

### U1. Device check for six rows and a spend row

- **Goal:** prove that six rows, including two spend rows, fit the Full layout before any code depends on it.
- **Requirements:** R15, R16; AE1
- **Dependencies:** none
- **Files:** `trmnl/full.liquid`
- **Approach:**
  1. Add the spend block to `trmnl/full.liquid` (KTD13).
  2. The person pastes the markup into the private plugin and checks it in the Markup Editor.
  3. Post a hand-built payload with the six rows of AE1, the last two being spend rows, to the webhook URL. Do not commit it: `server/test/summary.test.ts` compares the builder's output with `trmnl/sample-payload.json`, so U8 changes that file alongside the builder.
  4. Confirm the device shows all six rows.
- **Execution note:** this is a manual check on real hardware. If six rows or the spend row do not fit, stop and ask before changing the layout.
- **Test expectation:** none -- a manual device check. U8 commits the six-row sample payload with the builder change.
- **Verification:** the device shows four subscription rows unchanged and two spend rows reading "This month".

### U2. Capture model, redaction and the debug route

- **Goal:** every source returns a capture, the registry keeps the last good one, and `GET /api/debug` serves them.
- **Requirements:** R11, R12, R13; KTD1, KTD2, KTD14
- **Dependencies:** none
- **Files:**
  - `server/src/types.ts`
  - `server/src/sources/index.ts`
  - `server/src/capture.ts` (new)
  - `server/src/app.ts`
  - `server/src/sources/claude.ts`, `server/src/sources/codex.ts`, `server/src/sources/antigravity.ts`
  - `server/test/app-fixture.ts`
  - `server/test/capture.test.ts` (new)
  - `server/test/sources-routes.test.ts`
- **Approach:**
  1. **Types:** add the capture type to `server/src/types.ts`. Change `Source.read` to return `{ readings, capture }`.
  2. **Existing sources:** they return a minimal capture for now, so this unit changes no output. U3 to U5 fill it in.
  3. **Redaction:** `capture.ts` holds the redaction pass (KTD2).
  4. **Registry:** `SourceRegistry` stores the redacted capture with its time, keeps it on a failed read, and drops it in `forget`.
  5. **Route:** add `GET /api/debug` behind the existing Host and Origin check.
- **Patterns to follow:** `SourceRegistry.refresh` and its handling of the last good reading; `fakeSource` in `server/test/app-fixture.ts`.
- **Test scenarios:**
  - **Redaction:**
    - A capture with `token`, `session_id`, `apiKey`, `Authorization` and `credential_expires_at` keys at several depths comes back without them. `email`, `planType` and `usedPercent` stay.
    - Redaction leaves arrays and string values alone, and drops keys only.
    - Numeric `lifetimeTokens`, `peakDailyTokens`, a daily bucket's `tokens` and `input_tokens` survive. String-valued `access_token`, `refresh_token` and `id_token` are dropped.
  - **Registry:**
    - A read that succeeds stores its capture with `capturedAt`. A later read that throws keeps that capture, and the status shows `ok: false` with the error.
    - Removing a source and adding one with the same id starts with no capture.
  - **Route:**
    - `GET /api/debug` lists every source in source order, with its summary and raw capture.
    - With a foreign `Host`, `GET /api/debug` returns 403.
    - Covers AE5. A fake source whose capture holds an email and a workspace name shows them in `GET /api/debug`, while `GET /api/trmnl/preview` contains neither.
  - **Seams:** these tests use fake sources, so they prove the registry and route contract but not any real CLI's capture.
- **Verification:** the existing tests pass unchanged apart from the new `read` shape, and `GET /api/debug` on the running server lists each added source.

### U3. Claude Code capture

- **Goal:** each Claude installation captures its full `/usage` report and plan details.
- **Requirements:** R1, R4, R14; KTD3
- **Dependencies:** U2
- **Files:** `server/src/sources/claude.ts`, `server/test/claude.test.ts`, `server/test/fixtures/claude/` (a new scrubbed `usage-fable.json` and `auth-status.json`)
- **Approach:**
  1. Record a real `claude -p /usage` run that includes the Fable line, and a real `claude auth status --json`. Scrub both.
  2. Build summary facts from every `Current …` line.
  3. Run `auth status` with `configDirEnv` and keep its allowlisted fields (KTD3).
  4. Leave the weekly reading untouched.
- **Execution note:** record whether `claude -p /usage` prints a 5-hour line while a 5-hour window is active on the person's Max plan. If it never does, stop and ask the person before reviving the statusLine forwarder (KTD3).
- **Patterns to follow:** `toReading`, `configDirEnv` and the injected `run` in `server/src/sources/claude.ts`.
- **Test scenarios:**
  - **Summary and capture:**
    - The fixture with all-models and Fable lines gives two summary facts with percentages and reset times. The device reading is still the all-models weekly window only.
    - The raw capture holds the `result` text and only `authMethod`, `subscriptionType`, `planTier`, `orgName` and `email` from `auth status`. It never holds `session_id`, `credential_expires_at` or `loginExpiresAt`.
  - **Second run:**
    - The `auth status` run gets the same environment as the `/usage` run: `CLAUDE_CONFIG_DIR` set for `~/.claude-work`, and unset for the default `~/.claude`.
    - When `auth status` exits non-zero or prints bad JSON, the read still succeeds. The summary records that plan details are unavailable, and the weekly reading is unchanged.
  - **Existing behaviour:** a `/usage` failure still fails the whole read and keeps the last reading (existing behavior).
- **Verification:** on a signed-in machine, `GET /api/debug` shows the installation's plan and every `Current …` line `/usage` prints. The device row is unchanged.

### U4. Codex capture

- **Goal:** each Codex home captures its account, every bucket, credits, the spend-control limit, reset credits and token activity.
- **Requirements:** R2, R4, R14; KTD4
- **Dependencies:** U2
- **Files:** `server/src/sources/codex.ts`, `server/test/codex.test.ts`, `server/test/fixtures/codex/fake-app-server.mjs`, `server/test/fixtures/codex/` (new scrubbed `account.json` and `usage.json`, and an updated rate-limit fixture with `rateLimitsByLimitId` and `credits`)
- **Approach:**
  1. Check `account/read` and `account/usage/read` against the schema generated by codex-cli 0.172.0 (`GetAccountResponse`, `GetAccountTokenUsageResponse`) before writing the code.
  2. After `initialized`, send ids 2, 3 and 4.
  3. Settle once all three have answered or failed, or when the timeout fires (KTD4).
  4. Build summary facts per bucket in `rateLimitsByLimitId`, and for the credit balance, `individualLimit`, `availableCount`, plan type and lifetime tokens.
- **Patterns to follow:** `readRateLimits` in `server/src/sources/codex.ts` and its fake app-server fixture.
- **Test scenarios:**
  - **Requests and summary:**
    - The fake app-server receives exactly `initialize`, `initialized`, `account/rateLimits/read`, `account/read` and `account/usage/read`, and no other method.
    - Two buckets in `rateLimitsByLimitId` give two sets of summary facts. The device reading still comes from `rateLimits` mapped by window length.
    - `credits.unlimited: true` gives the fact "Unlimited". A balance string gives the balance rounded to a whole number.
  - **Failures:**
    - An error on `account/usage/read` still gives a successful read. The capture records that error.
    - An error on `account/rateLimits/read` fails the read and keeps the last reading (existing behavior).
    - A process that answers only the rate-limit read before the timeout gives a successful read. Both other reads are recorded as timed out, and the process is killed.
    - A process that answers nothing before the timeout fails the read, keeps the last reading, and is killed.
  - **Redaction:** the recorded usage fixture passed through the redaction pass keeps `lifetimeTokens`, `peakDailyTokens` and each daily bucket's `tokens`.
- **Verification:** on a signed-in machine, `GET /api/debug` shows the plan type, the credit balance and the same bucket percentages Codex's `/status` shows.

### U5. Antigravity capture

- **Goal:** the Antigravity source captures every model group and the AI-credit balance through `agy`'s JSON output.
- **Requirements:** R3, R4, R14; KTD5
- **Dependencies:** U2
- **Files:** `server/src/sources/antigravity.ts`, `server/test/antigravity.test.ts`, `server/test/fixtures/antigravity/` (new scrubbed `usage.json` and `credits.json`)
- **Approach:**
  1. Record real `/usage` and `/credits` JSON runs on `agy` 1.5.21, and confirm `response` matches text mode.
  2. Parse the envelope, and feed `response` to the existing `parseReport`.
  3. Capture `command.data` from both runs.
- **Execution note:** confirm from the real run that `response` matches text mode before switching. If it does not, stop and ask, because the device rows depend on it.
- **Patterns to follow:** `parseReport` and the injected `run` in `server/src/sources/antigravity.ts`.
- **Test scenarios:**
  - **Rows and capture:**
    - The `usage.json` fixture gives the same readings as today's `usage.tsv` fixture: keys, names, `usedPct`, and no `resetsAt` at 100% remaining.
    - The raw capture holds both groups' buckets and `remaining_credits`. The summary shows each bucket's used percentage and reset, and the credit balance.
  - **Failures:**
    - A `/credits` run that exits non-zero still gives a successful read, and the capture records the failure.
    - A `/usage` envelope with `status` other than `SUCCESS`, or stdout that is not JSON, fails the read and keeps every group's last reading (AE7 of the proof-of-concept plan).
- **Verification:** `GET /api/debug` shows the AI-credit balance, and the device rows match what `agy`'s `/usage` panel shows.

### U6. API org sources and the Keychain

- **Goal:** the person can add, re-key and remove Anthropic and OpenAI API orgs, with keys held only in the Keychain.
- **Requirements:** R5, R8, R9, R16, R18; F1; AE4; KTD6, KTD7
- **Dependencies:** U2
- **Files:**
  - `server/src/keychain.ts` (new)
  - `server/src/instances.ts`
  - `server/src/app.ts`
  - `server/src/index.ts`
  - `server/src/sources/index.ts`
  - `server/test/keychain.test.ts` (new)
  - `server/test/instances.test.ts`
  - `server/test/sources-routes.test.ts`
  - `server/test/app-fixture.ts`
  - `CLAUDE.md`
  - `README.md`
- **Approach:**
  1. **Keychain:** `keychain.ts` wraps `/usr/bin/security` behind a small interface of get, set, delete and has. The interface is injected into `createApp` and the API org sources. `runProcess` closes stdin, so the set path spawns `security -i` itself with stdin piped.
  2. **Instances:** they validate API org entries and order them by `PROVIDERS`.
  3. **Routes:** the add, remove and re-key routes follow KTD7's order. `GET /api/sources` adds `hasKey`.
  4. **Placeholder readers:** the API org readers fail with "not built yet" until U7 replaces them.
  5. **Docs:** rewrite the `CLAUDE.md` guardrails and the `README.md` lines per R18. Point `CLAUDE.md` at this plan alongside the proof-of-concept plan.
- **Execution note:** before writing `keychain.ts`, create a throwaway item through `security -i` on stdin, the same way the code will. Read it back, from the server's shell and from a second, unrelated process, and confirm neither read prompts. Report the second-process result to the person, since it is the open risk in Risks & Dependencies. Then delete the item. If a read prompts, stop and ask.
- **Patterns to follow:** `Instances.add` and its 400 and 409 results; `writeJsonAtomic`; the injected `RunProcess` in `server/src/process.ts`.
- **Test scenarios:**
  - **Keychain:**
    - Setting a key starts `/usr/bin/security -i`, and the key appears on stdin, never in the argument list.
    - A key containing a space, a quote or a newline is refused with 400 before `security` starts.
    - A delete of an item that is not there counts as success. `has` maps the exit code to true or false.
  - **Instances:**
    - "Anthropic API" gives id `anthropic-api:default`, and "OpenAI work" gives `openai-api:work`. `instances.json` holds `{ id, provider, label }` and no key.
    - API org instances list after every subscription instance, Anthropic before OpenAI.
  - **Routes:**
    - Covers F1. Adding an Anthropic org writes the Keychain item before `instances.json`, reads the source once, and returns 201 with `hasKey: true`.
    - Adding an org whose id is already listed returns 409, and the existing Keychain item is untouched.
    - Covers AE4. Removing the org deletes its Keychain item, its instance, its readings and its switch. No file under the data dir ever contains the key.
    - A Keychain delete failure returns 500 and leaves the source listed.
    - `PUT /api/sources/:id/key` replaces the item and reads the source once. On a Claude source it returns 400.
    - No response body or log line written during these tests contains the key.
- **Verification:** on the Mac, adding an org creates a `trmnl-dash` item in Keychain Access, removing it deletes the item, and no read prompts.

### U7. Anthropic and OpenAI spend readers

- **Goal:** each API org reads its month-to-date spend, its freshness and its extra capture.
- **Requirements:** R4, R6, R7, R10, R15; AE3; KTD8, KTD9, KTD10, KTD11, KTD12
- **Dependencies:** U6
- **Files:** `server/src/sources/anthropic-api.ts` (new), `server/src/sources/openai-api.ts` (new), `server/src/sources/index.ts`, `server/src/types.ts`, `server/test/anthropic-api.test.ts` (new), `server/test/openai-api.test.ts` (new), `server/test/fixtures/anthropic-api/`, `server/test/fixtures/openai-api/`
- **Approach:**
  1. **Confirm the contract:** confirm the request parameters, pagination and response fields from each API reference, and from one real read per provider, before writing a parser. Save scrubbed fixtures (KTD15).
  2. **Reading:** add an optional spend field (dollars and as-of time) to `ProviderUsage` and the reading type. The reading has no windows.
  3. **Requests:** build them from an injected `fetch` and the Keychain.
  4. **Fix hints:** each reader's fix hint names where that provider's console creates Admin keys.
  5. **Placeholders:** replace U6's placeholder readers.
- **Execution note:** if no Admin key is available yet, build from the documented response examples and leave the real-read verification for when the person supplies a key.
- **Patterns to follow:** `TrmnlClient.push` for injected `fetch`, the timeout and status handling; `SourceRegistry` for keeping the last good reading.
- **Test scenarios:**
  - **Anthropic:**
    - A two-page fixture is summed across both pages, converted from cents to dollars, and given an as-of time from `data_refreshed_at`, which also appears as a summary fact.
    - The request starts at the first of the current UTC month. On Dec 1 at 00:30 local time in a zone west of UTC, it still starts at Dec 1 00:00 UTC.
    - The request sends the beta header, `x-api-key` from the Keychain, and `anthropic-version`, to `api.anthropic.com` only.
  - **OpenAI:**
    - Daily buckets spread over two pages sum to month-to-date spend. The summary lists each `line_item` and says the costs come in daily buckets.
    - A 404 or other failure on the spend limit read still gives a successful read without the limit. A 200 adds the limit to the summary.
  - **Errors:**
    - Covers AE3. After a good read of $18.40, a 401 fails the read, keeps $18.40 with `ok: false`, sets the error to name the rejection, and gives the Admin key fix hint. The key text appears in no error or capture.
    - A 429 or a network error fails the read without a retry. Within that read, exactly one request was sent per endpoint.
    - A missing Keychain item fails the read with "No Admin key set".
    - An error body that contains the key text yields an error message with the key replaced, so no key reaches the card (R8).
    - Each recorded cost fixture passed through the redaction pass keeps its amounts and token counts.
- **Verification:** with a real key, `POST /api/sources/<id>/test` returns the month-to-date spend shown on each provider's usage page, allowing for the stated lag.

### U8. Spend rows and six device rows

- **Goal:** the payload carries one spend row per API org after the subscription rows, in up to six rows.
- **Requirements:** R14, R15, R16, R17; AE1, AE2, AE6; KTD13
- **Dependencies:** U1, U7
- **Files:** `server/src/summary.ts`, `server/test/summary.test.ts`, `server/test/scheduler.test.ts`, `trmnl/sample-payload.json`
- **Approach:**
  1. Rewrite `trmnl/sample-payload.json` and the test's sample readings to the six rows of AE1 that U1 posted.
  2. Set `MAX_ROWS` to 6.
  3. Add `spend` to `Row` and format it from the reading.
  4. Leave subscription rows untouched.
- **Patterns to follow:** `row` and `windowValues` in `server/src/summary.ts`.
- **Test scenarios:**
  - **Rows:**
    - Covers AE1. The six AE1 readings produce the shape of `trmnl/sample-payload.json`: four subscription rows as before, then `{ name: "Anthropic", spend: "$42.10" }` and the OpenAI row.
    - Covers AE2. Seven readings keep the first six in source order.
    - A spend of 0 formats as `$0.00` and still draws (Liquid treats `"$0.00"` as true).
    - A spend row has no `session` or `weekly` keys.
  - **Push and size:**
    - Covers AE6. A tick where only the OpenAI spend moved from 18.40 to 19.10 pushes, and a tick with no change does not.
    - The six-row sample payload stays well under 5,000 bytes.
- **Verification:** `GET /api/trmnl/preview` shows six rows with the two spend rows last, and the device shows the push.

### U9. Dashboard: API org sources and the Debug tab

- **Goal:** the person adds and manages API orgs and reads every source's capture in the browser.
- **Requirements:** R5, R9, R11, R15, POC R15; F1; KTD14
- **Dependencies:** U2, U6, U7
- **Files:** `web/src/api.ts`, `web/src/App.tsx`, `web/src/pages/Sources.tsx`, `web/src/pages/Debug.tsx` (new)
- **Approach:**
  1. **Types:** extend `Provider`, `Reading` (spend) and `SourceStatus` (`hasKey`) in `web/src/api.ts`.
  2. **Add form:** the Add a source form gains Anthropic API and OpenAI API, each with a label and an Admin key password input.
  3. **API org cards:** their description names the provider (Anthropic API or OpenAI API), because today's card falls back to `agy` when there is no config dir. They show "This month: $…", a key-set badge, and a password input with a Replace key button.
  4. **Debug tab:** add a Debug tab and page per KTD14.
- **Execution note:** there is no web test runner (POC KTD7). Prove each scenario in the running app.
- **Patterns to follow:** `SourceCard` and the Add a source form in `web/src/pages/Sources.tsx`; the tabs in `web/src/App.tsx`.
- **Test scenarios:**
  - **Sources page:**
    - Covers F1. Adding an OpenAI org with a label and key shows a new card with "Key set" and its spend, or its error and fix hint.
    - The Admin key inputs are `type="password"`, and they are cleared after a successful save. The key never appears in the page after it is saved.
    - Replace key on a failing org with a good key turns the card to Working.
    - Removing an org removes its card. A second add with the same label then succeeds.
  - **Debug tab:**
    - It shows one card per source with summary facts. Its toggle reveals the raw capture as formatted JSON.
- **Verification:** each scenario works against the running server, and `web` builds and lints cleanly.

---

## Verification Contract

There is no CI, so each check runs locally on the exact head before every push and pull request.

| Check | Where | Proves | Applies to |
|---|---|---|---|
| `npm test` | `server/` | Behavior in each unit's test scenarios | U2–U8 |
| `npm run typecheck` | `server/` | Types across the sources, capture, Keychain, summary and routes | U2–U8 |
| `npm run build` | `web/` | The dashboard compiles | U9 |
| `npm run lint` | `web/` | The template's lint rules pass | U9 |
| `GET /api/debug` | running server | Each source's capture, with no key, token or session id | U2–U7 |
| `GET /api/trmnl/preview` | running server | Six rows, the spend rows last, and no identity fields | U8 |
| Device shows the push | TRMNL device | The end-to-end path, including spend rows | U1, U8, final |

Stop dev servers by process ID or port, never by process name.

---

## Definition of Done

- Every unit's verification holds, and every check in the Verification Contract passes on the final head.
- The device shows today's subscription rows unchanged, plus a month-to-date spend row for each API org, from a scheduled push.
- The Debug tab shows every source's summary and raw capture.
- No Admin key, provider token or webhook URL appears in code, `server/data/`, logs, responses, captures, fixtures or tests. A grep of the diff and the data dir for each real key prefix finds nothing.
- TRMNL Dash calls no state-changing CLI method or Admin API endpoint (R4).
- `CLAUDE.md` and `README.md` match R18.
- Code from abandoned attempts is removed from the diff.
