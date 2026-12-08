---
title: Own Device Server - Plan
type: feat
date: 2026-12-03
topic: own-device-server
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-brainstorm
execution: code
---

# Own Device Server - Plan

## Goal Capsule

- **Objective:** The limits and spend numbers on the person's TRMNL device are about a minute behind the providers, instead of up to 15 minutes.
- **Means:** the TRMNL Dash server becomes the device's server under TRMNL's BYOS contract, draws the screen itself, and drops the webhook push to TRMNL's cloud. Any Mac on the home network can host it, and an agent skill binds the device to the Mac it runs on.
- **Product authority:** this Product Contract amends `docs/plans/2026-11-26-1310-feat-trmnl-dash-poc-plan.md`, `docs/plans/2026-12-02-1303-feat-full-account-and-api-usage-plan.md` and the `CLAUDE.md` guardrails. Where they conflict, this plan wins. Changes to Existing Contracts lists the known conflicts.
- **Open blockers:** none.

---

## Product Contract

### Summary

The TRMNL Dash server answers the device directly, in place of TRMNL's cloud. The device, on stock firmware, checks in about once a minute and receives a screen the server draws as a 1-bit image. The screen changes only when a number changed. The webhook push to TRMNL's cloud is removed.

The server runs on whichever Mac on the home network the person chooses, with nothing tied to one machine. An agent skill in the repo binds the device to the Mac it runs on: it uses a browser to set that Mac's address in the device's setup page, then approves the device in the dashboard once the person confirms it.

### Problem Frame

The person's limits and spend numbers move within minutes, and the device shows them up to 15 minutes late. Two limits in TRMNL's cloud set that delay. The cloud accepts 12 pushes an hour, so the server pushes at most every 5 minutes. The device then checks in on the cloud's schedule, not when new numbers arrive. Neither limit can be lowered from this project while the device talks to TRMNL's cloud.

The first request was a pull every second. Stock firmware cannot do that: each check-in is a wake from deep sleep that reconnects Wi-Fi, fetches and draws, and TRMNL's README puts that cycle at about 10.5 seconds on a battery-powered OG. Sources also cannot be read every second, because each read spawns a CLI or calls an Admin API.

The person wants to run the server on any of their Macs, not one fixed machine. The device holds one server address, and only its own setup page can change it. That page opens on a long press of the device's button and is served only on the device's own Wi-Fi network. Moving the server to another Mac therefore means a trip through that page, which the binding skill takes over.

### Key Decisions

- **About one minute on stock firmware.** (session-settled: user-directed — chosen over a true 1-second pull: that needs a firmware fork and USB power, and sources cannot be read that fast.) Governs R2, R5.
- **The server replaces the webhook push.** (session-settled: user-directed — chosen over keeping both delivery paths: one path to maintain.) Governs R18.
- **The home network reaches device routes only, and only an approved device gets a screen.** (session-settled: user-directed — chosen over binding the whole server to the network: the dashboard and Admin key routes stay local-only.) Governs R11, R13.
- **A device is registered by approval in the dashboard.** (session-settled: user-directed — chosen over registering the first device that asks: nothing registers without the person.) Governs R12, R14.
- **The screen redraws only when a number changes.** (session-settled: user-directed — chosen over a redraw every minute: fewer flashes and longer battery life.) Governs R3, R9.
- **The server draws the screen itself.** (session-settled: user-directed — chosen over capturing the current screen with a headless browser, and over running one of TRMNL's open-source BYOS servers: no browser, no second service, no reliance on TRMNL's stylesheet.) Governs R7, R8.
- **The drawn screen keeps today's content and arrangement.** The change is how the screen is made, not what it says. Governs R8.
- **Device traffic is plain HTTP on the home network.** The person accepted that the screen and the device key travel unencrypted on their own Wi-Fi. Governs R16.
- **The server does not serve firmware updates.** The person accepted that the device stays on the firmware it has. Governs R4.
- **Any Mac on the home network can host the server.** (user-requested 2026-12-09.) Each host keeps its own sources, keys and registration, and one host serves the device at a time. Governs R20–R23.
- **An agent skill binds the device to the current host through a browser.** (user-requested 2026-12-09.) The skill works in the device's setup page, because the firmware writes the server address only from that page. TRMNL's cloud dashboard cannot bind the device to a host. Governs R24–R28.

### Requirements

**Device check-in**

- R1. The server implements TRMNL's BYOS contract for one TRMNL OG device on stock firmware, as the [BYOS guide](https://docs.trmnl.com/go/diy/byos) defines it.
- R2. The server tells a registered device to check in again after 60 seconds.
- R3. The device receives a new image only when the screen's content changed since the image it holds. Otherwise the check-in names the image the device already shows, so the device neither downloads nor redraws.
- R4. The server never asks the device to update its firmware.

**Freshness**

- R5. The server re-reads every enabled source about once a minute. This pace is fixed and replaces the push interval.
- R6. A source whose read fails or has not finished keeps its last good reading on the screen.

**Screen**

- R7. The server draws the device screen as a 1-bit image at 800×480, with no browser and no TRMNL stylesheet.
- R8. The drawn screen shows what the device shows today: up to six rows in source order, session and weekly bars with reset text on subscription rows, month-to-date spend on API org rows, and a title bar with "AI usage" and a time.
- R9. The title-bar time is when the shown numbers last changed.
- R10. The dashboard's Preview page shows the image the device receives, beside the data it was drawn from.

**Registration and network**

- R11. Only the device's routes are reachable from the home network. The dashboard, source, Admin key and debug routes stay bound to `127.0.0.1` with the current `Host` and `Origin` check.
- R12. A device the server has not approved appears in the dashboard as waiting when it asks for a key. It receives no key and no screen until the person approves it.
- R13. The server gives a screen only to a request that carries the registered device's MAC address and the key the server issued to it. It refuses every other request without returning usage data.
- R14. The server holds one registered device. Approving a waiting device replaces the registered one and ends its key.
- R15. The device key is a secret. It never appears in logs, dashboard responses, captures or the screen.
- R16. The device and the server talk over plain HTTP on the home network.

**Dashboard and removal**

- R17. The dashboard's TRMNL page shows the server address to enter in the device's Wi-Fi setup, a waiting device with an approve action, and the registered device's MAC address, last check-in time, battery and signal as the device reports them.
- R18. The webhook push to TRMNL's cloud is removed, with its URL setting and stored value, the push interval setting, the Push now action, and the handling of TRMNL's 5 KB and 12-pushes-per-hour limits.
- R19. `docs/runbooks/deploy-to-trmnl.md` describes pointing the device at this server and approving it, both with the binding skill and by hand. `CLAUDE.md` and `README.md` describe the server and the skill as changed here.

**Hosting**

- R20. The server runs on any Mac on the person's home network. No code or committed config names one machine's address, hostname, user name or path.
- R21. Each host keeps its own sources, Admin keys, settings and device registration. Nothing is copied or synced between Macs.
- R22. The server address the TRMNL page shows (R17) is the host's current home-network address and the device port, found when the server runs.
- R23. One host serves the device at a time. Moving the device to another Mac means binding it to that Mac and approving it there (F4).

**Binding skill**

- R24. The repo carries an agent skill that binds the device to the Mac it runs on. It reads the server address from that Mac's TRMNL page, sets it as the server in the device's setup page through a browser, and saves it.
- R25. The skill asks the person to long-press the device's button to open the setup page. It cannot open the page itself.
- R26. The skill changes only the device's server setting. It never changes the device's saved Wi-Fi networks and never reads, asks for or stores a Wi-Fi password.
- R27. When the device asks the host for a key, the skill shows the waiting device's MAC address and approves it only after the person confirms that MAC (R12, R14).
- R28. The skill returns the Mac to the network it was on before it started, including when a step fails, and reports whether the device's first check-in reached the host.

### Key Flows

- F1. Register the device
  - **Trigger:** the person enters the server address in the device's Wi-Fi setup page, by hand or through the binding skill.
  - **Steps:** the device asks the server for a key. The dashboard shows the device as waiting. The person approves it. The device receives its key and then its first screen.
  - **Covered by:** R1, R12, R13, R14, R17, R24
- F2. Check in
  - **Trigger:** the device wakes 60 seconds after its last check-in.
  - **Steps:** the device sends its MAC address and key. The server answers with the current image's name and a 60-second sleep. The device downloads and draws the image only when the name is new to it.
  - **Covered by:** R2, R3, R13
- F3. A number changes
  - **Trigger:** a source read returns a different limit or spend number.
  - **Steps:** the server draws a new image with the new numbers and a new title-bar time. The device picks it up at its next check-in.
  - **Covered by:** R3, R5, R7, R9
- F4. Bind the device to the current host
  - **Trigger:** the person runs the binding skill on the Mac that should host the server, with that Mac's server running.
  - **Steps:** the skill reads the server address from the TRMNL page and asks the person to long-press the device's button. The Mac joins the device's setup network, and the skill sets the server in the setup page and saves it. The Mac rejoins the network it was on. The device clears its old key and asks this host for one. The skill shows the waiting MAC address, the person confirms it, and the skill approves it. The device receives its first screen from this host.
  - **Covered by:** R12, R14, R20–R28

```mermaid
flowchart TB
  A[Device wakes and checks in] --> B{Registered MAC and key?}
  B -->|no| C[Refused, no usage data]
  B -->|yes| D{Screen content changed?}
  D -->|no| E[Same image name: no download, no redraw]
  D -->|yes| F[New image: download and draw]
  E --> G[Sleep 60 seconds]
  F --> G
```

### Acceptance Examples

- AE1. **Covers R3, R9.** Given two check-ins with the same numbers, when the device makes the second, then it does not redraw and the title-bar time is unchanged.
- AE2. **Covers R3, R5, R9.** Given the Claude weekly window at 41%, when the next read returns 43%, then the device shows 43% and a new title-bar time at its next check-in.
- AE3. **Covers R12.** Given no registered device, when a device asks for a key, then the dashboard shows it as waiting and the device has no screen until the person approves it.
- AE4. **Covers R13.** Given a registered device, when a request carries its MAC address with a wrong or missing key, then the server refuses it and returns no usage data.
- AE5. **Covers R11.** Given another machine on the home network, when it requests a dashboard, source or Admin key route, then the server refuses it, and the device's routes still answer.
- AE6. **Covers R14.** Given a registered device, when the person approves a second waiting device, then the first device's key stops working.
- AE7. **Covers R6.** Given a source whose read fails, when the screen is drawn, then that source's row shows its last good reading and the other rows show their new numbers.
- AE8. **Covers R20, R21, R23, R24.** Given the device registered on Mac A, when the person starts the server on Mac B, sets up its sources there and runs the binding skill there, then after approval on Mac B the device shows Mac B's screen, and nothing was copied from Mac A.
- AE9. **Covers R27.** Given a waiting device whose MAC address the person does not confirm, when the skill reaches approval, then it does not approve the device and the device receives no key and no screen.
- AE10. **Covers R28.** Given the skill fails after the Mac joined the device's setup network, when the skill stops, then the Mac is back on the network it started on.

### Success Criteria

- On the person's device, a number that changed at a provider typically appears within about a minute. The worst case is one read pace plus one read plus one check-in, about two minutes if the measured read durations hold the one-minute pace.
- The device shows no TRMNL cloud content and needs no TRMNL account to keep working.
- Moving the device to another Mac takes one run of the binding skill, one long press and one confirmed approval.

### Scope Boundaries

- No firmware fork and no 1-second updates.
- One device. No TRMNL X or other panel sizes.
- No playlist, no other TRMNL plugins, and no relay of TRMNL's cloud screens.
- No webhook push kept as an alternative path.
- No heartbeat redraw on unchanged check-ins.
- No cloud fallback when the host Mac sleeps or the server stops.
- No TLS, and no reach from outside the home network.
- No firmware updates served to the device.
- No sync of sources, keys, settings or registration between Macs, and no automatic handover from one host to another.
- No binding through TRMNL's cloud dashboard: the firmware sets the server address only from the device's setup page.

### Changes to Existing Contracts

These items in the earlier plans and `CLAUDE.md` change. Everything else in them stands.

- The `CLAUDE.md` guardrail that the server binds to `127.0.0.1` only narrows to the routes R11 names. The device's routes answer the home network.
- The `CLAUDE.md` guardrail "Stay inside TRMNL's limits" no longer applies (R18).
- In the `CLAUDE.md` guardrail on secrets, the device key takes the webhook URL's place (R15, R18).
- POC R3 and R4, on the push interval and on 422 and 429 handling, are removed (R5, R18).
- POC KTD5, which accepts only trmnl.com webhook URLs, is removed with the webhook (R18).
- POC R14's payload byte size no longer bounds anything, and the Preview page shows the device image (R10).
- The POC scope line "No hosting, public URL or inbound webhook" still excludes hosting and a public URL. The server now accepts inbound requests from the home network (R11).
- `trmnl/full.liquid` and the HTML screen preview give way to the drawn image (R7, R10).
- R15 and R16 of the full account plan, on the spend row and the six-row limit, stand and carry over to the drawn screen (R8).
- The `CLAUDE.md` description of one local server gains that any Mac on the home network can host it, and its Map gains the binding skill (R19, R20, R24). The macOS-only rule stands.

### Dependencies / Assumptions

Stock firmware behavior, read from `usetrmnl/firmware` at commit `c143a16` (2026-12-02):

- The Wi-Fi setup page takes a custom server URL, and the firmware accepts `http://`.
- Saving a different server URL in the setup page clears the device's stored key, so the device asks the new server for one.
- The firmware applies the sleep time the server sends, with no minimum.
- The device neither downloads nor redraws when the server names the image it already shows.
- Every 8th redraw is a full flashing refresh.
- After a failed check-in the device keeps its last screen and retries every 5 minutes. It shows its own error screen on the 12th failed check, about an hour in. After the server returns, the device can take up to 5 minutes to catch up.
- Only the setup page writes the server address (`WifiCaptive::saveApiServer`). No check-in response changes it, so neither TRMNL's cloud nor this server can move the device to another host.
- A long press of the button opens the setup page and keeps the saved Wi-Fi networks (`button_wake_act`).
- The setup page is served only on the device's own access point, named from `WIFI_SSID` (`TRMNL`), and the device leaves the home network while it is open (`WifiCaptive::startPortal` sets `WIFI_MODE_AP`).
- The setup page's Advanced Server page saves the server alone through `/settings`. That handler trims trailing slashes and refuses an address without `http://` or `https://`.

Assumptions not yet verified:

- The person's device is a TRMNL OG at 800×480. Its first check-in reports its model and size.
- The firmware on the person's device behaves as the commit above does. The behaviors were read from the repository's head, not from the device's release, and R4 keeps the device on that release.
- Running each CLI's usage command once a minute costs no plan usage, and a one-minute pace stays inside each Admin API's limits.
- Each source read finishes well inside a minute. The read timeouts today are 30 to 90 seconds, and real durations are unmeasured.
- The host Mac stays awake and keeps one address on the home network while it serves the device. A new address means binding the device again.
- Each Mac that hosts the server has the CLIs signed in and the Admin keys in its own Keychain for the sources the person adds there.
- While the Mac is on the device's setup network it has no internet access unless it is also wired to the home network. An agent that needs the internet to act may not be able to drive the setup page from a Wi-Fi-only Mac.
- The device runs on USB power or is charged about every 9 days. TRMNL's README gives 13,433 updates for a 2,500 mAh charge as a theoretical figure, and an unchanged check-in uses less than a full update.

### Outstanding Questions

**Resolve Before Planning**

None.

**Deferred to Planning**

- Measure each source's read duration on real runs, and confirm the one-minute pace costs no plan usage and stays inside each Admin API's limits. If a source cannot hold the pace, bring its slower pace to the person before building.
- Choose how the server draws the image and which fonts it uses. A new dependency needs the person's approval under `CLAUDE.md`.
- Find, from a real device run, what the device shows while it waits for approval and how soon it asks again.
- Compare the firmware version the device reports at its first check-in with the commit under Dependencies, and recheck any behavior that differs.
- Find what a registered device does when the server refuses its key, and whether the server must ask it to reset so it requests a new one (R14).
- Decide which port the device's routes use, how the server finds the host's home-network address on any Mac, and how that address stays stable, for example with a DHCP reservation per host.
- Decide what the screen shows when no source is enabled, following what the device shows today with zero rows.
- Decide how the skill drives the setup page while the Mac is off the home network: for example a wired Mac, or one local step that joins the setup network, saves and rejoins with no agent round trip. Bring the choice to the person if a Wi-Fi-only Mac cannot run the skill as R24 states.
- Choose the browser the skill drives and how the Mac joins and leaves the device's setup network. A new dependency needs the person's approval under `CLAUDE.md`.
- Find, from a real device run, whether the setup page closes itself after the server is saved or needs its exit action, and how soon the device then asks the new host for a key.
- Decide where the skill lives in the repo and how it finds the host's dashboard address.

### Sources / Research

- [TRMNL BYOS guide](https://docs.trmnl.com/go/diy/byos): the device contract, the image formats per model, and the rule that an unchanged image keeps its name.
- `usetrmnl/firmware` at commit `c143a16`: `src/sleep_session.cpp` and `lib/trmnl/src/refresh_interval.cpp` for the sleep timer, `lib/trmnl/include/http_client.h` for `http://`, `lib/wificaptive/portal/index.html` and `lib/wificaptive/src/WifiCaptive.cpp` for the custom server field and the key it clears, `src/display.cpp` for the 8th-redraw rule, `src/display_session.cpp` for the unchanged-image path, `src/http_result_handling.cpp` for failed check-ins, `src/button.cpp` for the long press that opens the setup page, `lib/wificaptive/src/WifiCaptive.cpp` (`startPortal`, `saveApiServer`) for the setup network and the only write of the server address, and `lib/wificaptive/src/WebServer.cpp` for the `/settings` handler.
- `server/src/index.ts` and `server/src/app.ts`: the `127.0.0.1` binding and the `Host` and `Origin` check that R11 keeps for non-device routes.
- `server/src/scheduler.ts` and `server/src/sources/index.ts`: today's tick reads every enabled source in sequence and waits the push interval after the tick ends.
- `server/src/summary.ts`: `providersKey` already separates the rows from the `updated` time, which is the change test R3 needs.
- `server/src/screen.ts` and `trmnl/full.liquid`: today's screen, which R8 carries over.
