# TRMNL Dash

TRMNL Dash shows Claude Code, OpenAI Codex, and Google Antigravity plan usage, plus Anthropic and OpenAI API spend, on a TRMNL device. A Hono server on any Mac on the home network collects usage from each official CLI and spend from each API org's Admin API, draws the screen as a 1-bit PNG, and serves it to the device as the device's own server under TRMNL's BYOS contract. A Vite + React + TypeScript + shadcn/ui dashboard manages sources, approves the device, previews the screen, and shows everything each source captured. A project skill binds the device to the Mac it runs on. Node and TypeScript throughout, with npm. It runs on macOS only, because Admin keys live in the macOS Keychain.

The project is a proof of concept. [docs/plans/2026-11-26-1310-feat-trmnl-dash-poc-plan.md](./docs/plans/2026-11-26-1310-feat-trmnl-dash-poc-plan.md) is the source of truth for architecture, usage sources, the data model, the payload and markup, routes, dashboard pages, and implementation units, as amended by [docs/plans/2026-12-02-1303-feat-full-account-and-api-usage-plan.md](./docs/plans/2026-12-02-1303-feat-full-account-and-api-usage-plan.md) and then by [docs/plans/2026-12-03-1852-feat-own-device-server-plan.md](./docs/plans/2026-12-03-1852-feat-own-device-server-plan.md). The later plan wins where they conflict. Read the sections a task touches before changing code, and build the units in order.

## Map

- `server/`: two Hono apps. `src/app.ts` is the dashboard's API on `127.0.0.1:8787`; `src/device-app.ts` holds only the device's routes, on `0.0.0.0:8788`. `src/sources/{claude,codex,antigravity}.ts` read subscription usage, `src/sources/{anthropic-api,openai-api}.ts` read API spend, `src/keychain.ts` keeps Admin keys in the Keychain, `src/capture.ts` redacts each source's capture for the debug view, `src/summary.ts` builds the provider rows, `src/screen.ts` draws them with `src/bitmap.ts` and the Spleen fonts in `server/fonts/` read by `src/bdf.ts`, `src/device-screen.ts` keeps the current and previous image, `src/device.ts` keeps the device registration and its key, `src/host.ts` works out the server address for the device, `src/scheduler.ts` reads the sources every minute, and `src/instances.ts` keeps the sources the person added. There are no default sources.
- `.claude/skills/bind-trmnl-device/`: the skill and script that point the device at this Mac through its setup page.
- `web/`: the dashboard. Vite proxies `/api` to the server.

## Guardrails

- **Subscription usage comes from the unmodified official CLIs only:** `claude -p /usage` and `claude auth status` run with each installation's `CLAUDE_CONFIG_DIR` (unset for the default `~/.claude`, whose login Claude Code stores under a different key), `codex app-server` over stdio JSON-RPC run with each source's `CODEX_HOME`, and `agy -p /usage` and `agy -p /credits`. Never read, store, or mint a CLI's sign-in token, and never call a private subscription endpoint, because each CLI owns its own sign-in and the providers' terms forbid it.
- **API spend comes from each provider's Admin API, read-only:** Anthropic's usage and cost analytics and OpenAI's costs and spend limit, called with the Admin key the person pasted. Call only read endpoints, and never a CLI method that changes account state.
- **The device key and the Admin keys are the secrets.** The device key lives in `server/data/device.json` (gitignored, mode 0600) and is handed to the device once. Admin keys live only in the macOS Keychain, written through `security -i` on stdin so they never appear in a process argument list. Neither ever appears in logs, dashboard responses, captures, or the screen.
- **Only the device's routes face the home network.** The dashboard's API binds to `127.0.0.1` only and answers 403 to any request whose `Host` or `Origin` is not local. The device app holds nothing but `/api/setup`, `/api/display`, `/api/log` and `/images/:file`, and serves the screen only to the approved device's key.
- **Never send the device an answer that can harm it:** no `status` 500 or 202, no `reset_firmware`, and no `update_firmware: true`. A refusal is HTTP 401.
- **A failed read keeps the last good reading** and sets `ok: false`, so the device never blanks on one bad poll.
- **Resolve the plan's open questions from real output**, such as Codex's protocol schema or a local `agy` run, never from guessed field names.
- **UI uses shadcn/ui defaults** with no custom styling.

## How to work

- **Think before coding.** State your assumptions and tradeoffs. When the request allows materially different readings, present them instead of picking one silently. If a simpler approach exists or the request seems mistaken, say so in a sentence and continue as asked.
- **Decide the routine, ask on the consequential.** Make routine calls yourself and report them: naming, file placement, which pattern to follow, test shape, sequencing, how to fix a failing check. Ask, with a recommendation and its evidence, where being wrong is costly or taste decides: what to build or cut, what the dashboard or device shows, the data model, payload, or route contract, a new dependency, and anything hard to reverse. Finish the independent work first.
- **Simplest surgical change.** Write the minimum code for the demonstrated need: no speculative features, configurability, fallbacks, or abstractions for single-use code. Match the surrounding style, leave adjacent code alone, and report unrelated defects as follow-ups. Delete what your change makes obsolete.
- **Get buy-in before hardening.** Before adding complexity for a race, failure, or security edge case the request did not ask for, state the concrete failure mode, its likelihood, and its cost, and let the user decide.
- **Fix the root cause.** Trace a failure to its source and fix it there. Use a suppression only for a demonstrated false positive, keep it narrow, and say why it applies.
- **Define the finish line first.** Make it verifiable: a test of public behavior that fails then passes, the image from `GET /api/device/screen.png`, or a device check-in that downloads it. Run the smallest check that could falsify your claim, say what it proved and did not, and rerun a passing check only after a change.
- **Finish the whole task.** Do not end a turn with a summary that announces the next step, an offer to continue, or a question about work already requested. A text-only turn is a report, not proof: wait for background commands and subagents first. Stop only when nothing can advance without the user, or before an irreversible action such as a push or a delete.
- **Delegate rarely.** Use a subagent only for a sizeable independent investigation; do checks, lookups, and small reviews yourself. Keep tool output small: send long output to a scratch log and read failures from it, read files by range, and write shell commands without command substitution.
- **Land working slices.** Retained work lands with its docs; a spike's scaffolding does not merge.
- **Report plainly.** Say in a sentence what you are about to do before the first tool call. Close with the outcome, then the decisions and assumptions you made on the user's behalf.

## Verify

- There is no CI, so a check skipped locally is skipped for good. Run the checks each touched package defines on the exact head before every push and pull request.
- Stop dev servers by process ID or port, never by process name.

## Writing

Write plain, durable prose in docs, comments, and messages: active voice, short sentences, no mannered phrasing or invented labels, and every safety condition and scope qualifier kept. Use the plan's terms (provider, source, window, merge variables) verbatim. Anchor docs and comments to symbols or quoted code, not line numbers or issue history. Add a policy doc, decision entry, or report only when asked or needed to ship.

A commit subject or PR title is one imperative sentence naming the outcome: no type prefix or trailing period, about 72 characters. The body says what changed, why, and what the diff cannot show.
