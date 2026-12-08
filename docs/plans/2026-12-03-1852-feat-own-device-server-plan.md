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
- **Means:** the TRMNL Dash server becomes the device's server under TRMNL's BYOS contract (KTD1, KTD4), draws the screen itself (KTD2), and drops the webhook push to TRMNL's cloud. Any Mac on the home network can host it, and an agent skill binds the device to the Mac it runs on (KTD9).
- **Product authority:** this Product Contract amends `docs/plans/2026-11-26-1310-feat-trmnl-dash-poc-plan.md`, `docs/plans/2026-12-02-1303-feat-full-account-and-api-usage-plan.md` and the `CLAUDE.md` guardrails. Where they conflict, this plan wins. Changes to Existing Contracts lists the known conflicts.
- **Execution profile:** one pull request, units U1 to U8 in order.
- **Stop conditions:** stop and ask the person if a source cannot hold the one-minute pace (U2 verification), if a reply the server must send would reset the device (KTD4), or if a new npm package seems needed. KTD2 already approves the vendored Spleen font and no package.
- **Who finishes:** an agent implements, verifies and opens the pull request. The person runs the binding skill against the real device, which needs a long press on its button. That run gates the merge (Open Questions).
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
- **Any Mac on the home network can host the server.** (session-settled: user-directed — chosen over a single fixed host Mac: the person wants to run the server on any of their Macs.) Each host keeps its own sources, keys and registration, and one host serves the device at a time. Governs R20–R23.
- **An agent skill binds the device to the current host through a browser.** (session-settled: user-directed — chosen over binding only by hand in the device's setup page: the person asked for an agent skill that does the binding with a browser.) The skill works in the device's setup page, because the firmware writes the server address only from that page. TRMNL's cloud dashboard cannot bind the device to a host. Governs R24–R28.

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
- Considered and not built: recovery when a host loses `server/data/device.json` while the device still holds that host's key. Saving the same server address does not clear the device's key, so the device would be refused until it is bound with a different address or soft-reset. The file sits beside `instances.json` and is lost only if the person deletes it. Build recovery if that happens in practice.
- Considered and not built: a limit on how often home-network clients may ask for a key. The waiting slot holds one device and is replaced by the latest request (KTD6), so repeated requests cost nothing. Approval names the MAC the person confirmed. Add a limit if a waiting device is ever displaced before the person can approve it.
- Considered and not built: storing the waiting device and the last check-in across restarts. The device asks again within 5 minutes, or at once after a short press, and checks in every minute. Persist them if restarts become frequent.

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
- While the Mac is on the device's setup network it has no internet access unless it is also wired to the home network. An agent that needs the internet to act may not be able to drive the setup page from a Wi-Fi-only Mac. KTD9 plans around this.
- The device runs on USB power or is charged about every 9 days. TRMNL's README gives 13,433 updates for a 2,500 mAh charge as a theoretical figure, and an unchanged check-in uses less than a full update.

### Outstanding Questions

**Resolve Before Planning**

None.

**Review items left open**

- The document review proposes two Product Contract edits that follow from the planning fixes and await the person's approval. In Scope Boundaries, the item on a host losing `device.json` no longer holds, because a binding run now always clears the device's key (KTD9). Remove it, or say that a binding run recovers. In Success Criteria, moving the device also takes a short press after approval (KTD10).

**Gate on merging**

- The person runs F4 with the real device: long-press, bind, approve, first screen. That run also checks four things the firmware source cannot settle. Does the reported firmware version match commit `c143a16`? Does the device show the waiting message from KTD4? How long does the setup page take to close after Save and Connect? Do the screen's fonts read well on the panel? The pull request stays unmerged until the person reports the run.

### Sources / Research

- [TRMNL BYOS guide](https://docs.trmnl.com/go/diy/byos): the device contract, the image formats per model, and the rule that an unchanged image keeps its name.
- `usetrmnl/firmware` at commit `c143a16`: `src/sleep_session.cpp` and `lib/trmnl/src/refresh_interval.cpp` for the sleep timer, `lib/trmnl/include/http_client.h` for `http://`, `lib/wificaptive/portal/index.html` and `lib/wificaptive/src/WifiCaptive.cpp` for the custom server field and the key it clears, `src/display.cpp` for the 8th-redraw rule, `src/display_session.cpp` for the unchanged-image path, `src/http_result_handling.cpp` for failed check-ins, `src/button.cpp` for the long press that opens the setup page, `lib/wificaptive/src/WifiCaptive.cpp` (`startPortal`, `saveApiServer`) for the setup network and the only write of the server address, and `lib/wificaptive/src/WebServer.cpp` for the `/settings` handler.
- `server/src/index.ts` and `server/src/app.ts`: the `127.0.0.1` binding and the `Host` and `Origin` check that R11 keeps for non-device routes.
- `server/src/scheduler.ts` and `server/src/sources/index.ts`: today's tick reads every enabled source in sequence and waits the push interval after the tick ends.
- `server/src/summary.ts`: `providersKey` already separates the rows from the `updated` time, which is the change test R3 needs.
- `server/src/screen.ts` and `trmnl/full.liquid`: today's screen, which R8 carries over.

---

## Planning Contract

Product Contract preservation: Product Contract unchanged in scope. The document review's two proposed Product Contract edits wait under Outstanding Questions. The two 2026-12-09 Key Decisions now carry their `session-settled:` labels. Firmware facts read for planning live under Firmware Contract below. The "Deferred to Planning" questions are resolved by the KTDs and units here, and the real-device checks moved to the merge gate.

### Firmware Contract

The device's side of the exchange, read from `usetrmnl/firmware` at `c143a16`. The units build against these facts.

| Exchange | What the firmware sends or does | Source |
|---|---|---|
| `GET <server>/api/setup` | Sends `ID` (MAC), `FW-Version`, `Model`, `Width`, `Height`, `RSSI`. Calls it only while it holds no key. | `src/services/device_setup.cpp`, `lib/trmnl/src/api-client/request_headers.cpp` |
| Setup answer `status: 200` | Stores `api_key` and `friendly_id`. An empty `image_url` shows the friendly ID screen, then the device goes on to `/api/display`. | `lib/trmnl/src/parse_response_api_setup.cpp`, `DeviceSetup::perform` |
| Setup answer `status: 404` | Shows the server's `message` under the logo (only when the HTTP status is 200 and the JSON `status` is 404), then sleeps 300 seconds. | `src/setup_session.cpp` (`showMacNotRegistered`, `applyDefault`) |
| `GET <server>/api/display` | Sends `ID`, `Access-Token`, `Battery-Voltage`, `RSSI`, `FW-Version`, `Model`, `Width`, `Height`, `Refresh-Rate` and others. | `request_headers.cpp` |
| Display answer `status: 0` | Applies `refresh_rate`. When `filename` names a file it already holds, it draws nothing new. Otherwise it downloads `image_url`. An empty `image_url` downloads nothing. Only PNG and JPEG images are stored under `filename`. A BMP is stored only as `/current.bmp`, so a BMP is downloaded and redrawn on every check-in. | `src/display_session.cpp` (`handleApiDisplayResponse`, `downloadAndShow`) |
| Display answer `status: 500` or `reset_firmware: true` | Calls `resetDeviceCredentials`, which clears the saved Wi-Fi networks and every preference, the server address included. | `src/request_handling.cpp`, `src/setup_session.cpp` |
| Display answer `status: 202` | Polls every 5 seconds for 50 wakes. | `lib/trmnl/src/refresh_interval.cpp` (`applyFastPoll`) |
| Any HTTP status other than 200, 301 or 429 | Counts as a failed check-in: keeps the screen and retries every 300 seconds, with an error screen on the 12th failure. | `src/services/http_retry_request.cpp`, `src/http_result_handling.cpp` |
| Image download | Sends `ID` and `Access-Token` only when the image URL has the same origin as the server address. Accepts BMP (detected by `BM`), PNG (only with `Content-Type: image/png` exactly) and JPEG. | `HttpRetryRequest::applyRequestSettings` |
| PNG format | Grayscale at bit depth 1 decodes straight to the 1-bit panel. The firmware checks only the signature, the `IHDR` chunk and a non-zero size before it draws. | `lib/trmnl/src/png.cpp` (`parsePNGHeader`), `src/png_render.cpp` |
| Image file name | Names up to 31 characters are stored as given, and longer names are shortened. Before it stores a new image, the firmware deletes each stored file whose name shares the new name's first 13 characters, and each file whose name does not end in a 10-digit timestamp from the last 24 hours. | `src/filesystem.cpp` (`filesystem_fix_filename`, `filesystem_purge_old_file`, `filesystem_extract_timestamp`) |
| Setup page | Open network `TRMNL-` plus the last three MAC bytes in hex, page at `http://4.3.2.1`. The device screen shows the network name. "Save and Connect" posts `/exit`, and the device restarts onto a saved network. The setup network gives `4.3.2.1` as the gateway, so a Mac on it still has a default route. `/settings` accepts an empty server, and saving any server that differs from the stored one clears the device's key. | `WifiCaptive::getAPSSID`, `WifiCaptive::startPortal`, `WifiCaptive::saveApiServer`, `lib/wificaptive/src/WebServer.cpp` |

### Key Technical Decisions

- KTD1. **Two listeners: the dashboard app stays on `127.0.0.1:8787`, and a device app on `0.0.0.0:8788` serves only device routes.** A home-network client can send any `Host` header, so the `Host` and `Origin` check cannot keep it out of a listener it can reach. A separate app that holds only `/api/setup`, `/api/display`, `/api/log` and `/images/:file` keeps R11 true by construction. Binding to every interface rather than the current address keeps working when the address changes. (R11, R16)
- KTD2. **Spleen bitmap fonts, a BDF parser and a 1-bit PNG encoder of our own on Node's built-in `zlib`, with no npm package.** (session-settled: user-directed — chosen over @napi-rs/canvas with Inter and over satori with resvg: no npm package or native binary, pixel-exact text on a 1-bit panel, and tests that can compare exact bytes.) Vendor only the sizes the layout uses, from 8x16, 12x24 and 16x32, under `server/fonts/` with Spleen's BSD-2 license. A character the font lacks draws as `?`, and text that does not fit its cell is cut at the cell edge. The encoder writes grayscale at bit depth 1, a filter byte of 0 before each row, `zlib.deflateSync` for the image data and `zlib.crc32` for each chunk. The image is a PNG, not a BMP, because the firmware stores only PNG and JPEG images under their name (Firmware Contract), so only they skip the download and redraw that R3 rules out. (R3, R7, R8)
- KTD3. **The image's name is a fixed prefix plus a hash of its bytes: `trmnl-dash-v1-` plus the first 16 hex digits of its SHA-256.** That is 30 characters, under the firmware's 31. Every name shares its first 13 characters, so the firmware deletes the previous screen when it stores a new one (Firmware Contract, image file name), and old screens never fill its flash. The name has no extension, because the firmware reads the format from `Content-Type`. Equal screens get equal names, so R3 needs no extra state on the device side. The title-bar time is part of the image, so each change of numbers gets a new name. (R3, R9)
- KTD4. **Answers never use `status: 500`, `status: 202` or `reset_firmware`, and never set `update_firmware`.** Per the Firmware Contract, the first and third wipe the device's Wi-Fi and server address, and the second drains the battery. Refusals use HTTP 401 with no usage data, which the device treats as a failed check-in. A device the server has not approved gets HTTP 200 with JSON `status: 404` and a message telling the person to approve it in TRMNL Dash. (R4, R12, R13, R14)
- KTD5. **`image_url` is built from the `Host` header of the device's own `/api/display` request.** The URL then shares the device's server origin, so the firmware sends `ID` and `Access-Token` with the download, and `/images/:file` checks them exactly as `/api/display` does. No host address detection sits on the check-in path. (R13, R20)
- KTD6. **The registration lives in `server/data/device.json` (mode 0600). The waiting device and the last check-in live in memory.** The registration holds the MAC, the key, a 6-character friendly ID and the approval time. The key is 24 random bytes in base64url, compared in constant time. The waiting slot holds the latest unapproved MAC with its model, firmware and size, and approval must name that MAC. The registration also records whether its key was handed out. `/api/setup` returns the key once, in the first answer after approval. A later setup request from the registered MAC goes to the waiting slot like any other, so a client that knows the MAC cannot fetch the key. The registered key keeps working until a new approval replaces it. (R12, R13, R14, R15, R21)
- KTD7. **The scheduler reads every enabled source in turn, then updates the screen. Each tick starts 60 seconds after the previous tick started, or at once when that tick took longer.** Reads stay one at a time, as `SourceRegistry.refreshEnabled` does today so CLI processes never pile up. Timing ticks from their start keeps each source's pace at one minute while all reads together take less than a minute. The pace is a constant, and the push interval setting goes away. After a fresh start whose reads all failed, with at least one source enabled, the screen draws no image yet, carrying over the rule in `Scheduler.run` today. (R5, R6)
- KTD8. **The TRMNL page's server address comes from the default route's interface.** `route -n get default` names the interface, and `os.networkInterfaces()` gives its IPv4 address. The address is worked out on each request, so a changed address shows. There is no fallback when the Mac has no default route: the page says it found no address. (R20, R22)
- KTD9. **The binding skill is a project skill at `.claude/skills/bind-trmnl-device/`. One script runs the whole time the Mac is off the home network.** The agent loses its connection on the device's setup network, so the script works without it. It joins the setup network with `networksetup`. It first saves an empty server with a `POST http://4.3.2.1/settings` of `{"server":""}`, so the device always drops its key and asks this host for one, even when it already held this host's address. It then drives `http://4.3.2.1` with `ardia browse` in a background tab: open Advanced, then Server, fill the address, save. If the run fails after the empty save but before the browser save, the trap saves `serverUrl` through `/settings` before it exits, so the device never restarts with no server and falls back to TRMNL's cloud. The result line then says to run the skill again. The return to the home network runs on success and, through a trap on `EXIT`, `INT` and `TERM`, on any failure (R28). It posts `http://4.3.2.1/exit` if the setup page still answers, so the device closes its network and restarts onto its saved one. It then waits until a local interface again holds the IPv4 address in `serverUrl` and the default route's gateway is not `4.3.2.1`, because the setup network also gives the Mac a default route. It turns Wi-Fi off and on if that has not happened in time, so macOS joins its preferred network again. The script has a fixed total time budget that includes that fallback. The script never handles a Wi-Fi password, because the setup network is open (R26). Ardia drives the person's own browser from a local command that needs no network, in background tabs that do not take focus. (R24–R28)
- KTD10. **The skill approves through the local dashboard API after the person confirms the MAC.** It polls `GET /api/device` until a waiting device appears. It shows the MAC beside the network name the person typed, and offers approval only when the MAC's last three bytes match that name. It does not offer a device that does not match, and it keeps polling until its wait ends. Only after the person confirms does it call `POST /api/device/approve` with that MAC. It then asks the person to short-press the device's button, which makes the device ask again at once instead of after 300 seconds. Because the script always clears the device's key (KTD9) and a registered MAC's later setup request waits for approval (KTD6), the same steps work on a Mac that hosted the device before. (R12, R27)

### High-Level Technical Design

Two listeners share one process and one set of stores. The home network reaches only the device app.

```mermaid
flowchart TB
  subgraph Mac[Host Mac, one Node process]
    Sched[Scheduler: read sources, then wait 60 s] --> Reg[SourceRegistry: last good readings]
    Sched --> Screen[DeviceScreen: rows, change time, PNG, name]
    Reg --> Screen
    Dash[Dashboard app on 127.0.0.1:8787] --> Reg
    Dash --> Screen
    Dash --> Dev[DeviceStore: registration, waiting, last check-in]
    DevApp[Device app on 0.0.0.0:8788] --> Dev
    DevApp --> Screen
  end
  Web[Dashboard in a local browser] --> Dash
  Skill[Binding skill on the host] --> Dash
  Device[TRMNL device on home Wi-Fi] --> DevApp
```

Check-in and binding, as the device and the skill see them:

```mermaid
sequenceDiagram
  participant P as Person
  participant S as Binding skill
  participant D as Device
  participant H as Host device app
  S->>S: GET /api/device for the server address
  S->>P: Long-press the button, read TRMNL-XXXXXX
  S->>D: Join TRMNL-XXXXXX, clear and set the server at 4.3.2.1, exit
  S->>S: Rejoin home network
  D->>H: GET /api/setup (ID)
  H-->>D: 200, status 404, approve-me message
  S->>P: Waiting MAC aa:bb:..:XX:XX:XX, approve?
  P->>S: Yes
  S->>H: POST /api/device/approve (via 127.0.0.1:8787)
  S->>P: Short-press the button
  D->>H: GET /api/setup (short press or after 300 s)
  H-->>D: status 200, api_key, friendly_id
  D->>H: GET /api/display (ID, Access-Token)
  H-->>D: status 0, filename trmnl-dash-v1-..., image_url, refresh_rate 60
  D->>H: GET /images/trmnl-dash-v1-... (ID, Access-Token)
```

### Assumptions

These are unconfirmed bets this plan makes. Review them before merge.

- Port 8788 is free on each host. The device port is a constant next to 8787. It is not a setting.
- Ardia is installed on each Mac that runs the binding skill, with "Let the ardia command control Ardia" turned on. The skill says what is missing and stops before it joins the setup network.
- macOS rejoins the network it was on after the device leaves AP mode. macOS 27 hides the current network name from `networksetup -getairportnetwork en0`: it printed "not associated" on a connected Mac. So R28 relies on auto-join of the preferred network, not on a saved network name.
- macOS may show its captive network window when the Mac joins the setup network. The skill goes on in Ardia either way.
- Joining an open network with `networksetup` works without admin rights on the person's Macs. Removing `TRMNL-XXXXXX` from the preferred networks may ask for admin rights. If it does, the skill leaves the entry and says so.
- The screen updates once per tick, not after each source read. The worst case stays as Success Criteria states it.

### Deferred to Implementation

- Exact pixel metrics of the layout: cell padding, bar height and font size per text role. Match `trmnl/full.liquid`'s structure, and adjust after the person sees the real panel.
- Whether `/api/log` needs any body handling beyond answering 204.
- The script's total time budget, and how long it waits for the home network before it turns Wi-Fi off and on.

---

## Implementation Units

### U1. Draw the device screen as a 1-bit PNG

- **Goal:** a pure module that turns rows and a title-bar time into an 800×480 1-bit PNG.
- **Requirements:** R7, R8, KTD2
- **Dependencies:** none
- **Files:**
  - Create `server/src/bdf.ts` (parse a BDF font into glyph bitmaps).
  - Create `server/src/bitmap.ts` (an 800×480 bit buffer with rectangles, text and PNG encoding).
  - Rewrite `server/src/screen.ts` (lay out rows and the title bar, replacing the Liquid renderer).
  - Create `server/fonts/` with the Spleen BDF files the layout uses, plus `server/fonts/LICENSE`.
  - Create `server/test/screen.test.ts`.
- **Approach:**
  1. Mirror `trmnl/full.liquid`: two columns filled left to right, up to six cells, and a title bar at the bottom with "AI usage" on the left and the time on the right.
  2. A cell shows the name. A session bar shows its label, its reset text when present, its percent and a filled track. A weekly bar follows, then the spend value with "This month" for API rows.
  3. Encode per KTD2: the PNG signature, `IHDR` (800, 480, bit depth 1, color type 0), one `IDAT` holding the deflated rows, and `IEND`. Each row is a filter byte of 0 and 100 bytes, top row first, where a set bit is white as grayscale PNG defines. The real-device run confirms the panel shows it that way round.
  4. Read the font files once at module load.
- **Patterns to follow:** `server/src/summary.ts`'s `Row` type is the input. Keep the module free of I/O apart from reading the font files.
- **Test scenarios:**
  - An empty row list encodes a PNG whose `IHDR` gives 800×480, bit depth 1 and color type 0. Inflating its `IDAT` gives 480 rows of 101 bytes that each start with filter byte 0, and every chunk's CRC checks.
  - The same rows and time encode byte-identical files twice.
  - Changing one row's weekly percent from 41 to 43 changes the bytes.
  - A 60% session bar fills about 60% of its track width, read back from the bit buffer.
  - A name with a character outside the font, such as `☃`, draws without throwing, and draws the same pixels as `?`.
  - A name longer than the cell draws no pixel past the cell's right edge.
  - Seven rows draw only the first six.
  - The BDF parser reads a glyph's bounding box and bitmap from a small BDF fixture.
- **Verification:** the tests pass, and a PNG written from sample rows opens in Preview.app and shows today's layout.

### U2. Replace the push loop with the device screen

- **Goal:** the scheduler reads at a fixed one-minute pace and updates a `DeviceScreen` that redraws only when the rows change. Everything that pushed to TRMNL's cloud is gone.
- **Requirements:** R3, R5, R6, R9, R18, KTD3, KTD7
- **Dependencies:** U1
- **Files:**
  - Create `server/src/device-screen.ts`.
  - Modify `server/src/scheduler.ts`, `server/src/summary.ts`, `server/src/config.ts` and `server/src/app.ts`.
  - Delete `server/src/trmnl.ts`, `trmnl/full.liquid` and `trmnl/sample-payload.json`.
  - Remove `liquidjs` from `server/package.json` and `server/package-lock.json`.
  - Update `server/test/scheduler.test.ts`, `server/test/summary.test.ts`, `server/test/config.test.ts` and `server/test/app-fixture.ts`. Delete `server/test/trmnl-routes.test.ts` and create `server/test/device-screen.test.ts`.
- **Approach:**
  1. `DeviceScreen.update(readings, noSources, now)` builds rows with the existing row mapping. When `providersKey` changed, it records `now` as the change time, draws through U1 and names the image per KTD3, keeping the image it replaces as the previous one. Otherwise it keeps the image and the time.
  2. `buildSummary` drops `body`, `bytes`, `tooLarge` and `MAX_PAYLOAD_BYTES`. It keeps the rows, `providersKey` and the `updated` formatting, which now takes the change time.
  3. `Scheduler` takes the screen in place of the client and the config, and keeps the restart rule per KTD7.
  4. `ConfigStore` keeps only `sources`. It drops every other key from an existing `config.json` on load and rewrites the file when it held one (R18 "stored value"). Its code then names neither old key, so the `rg` checks below stay meaningful.
  5. Remove `PUT /api/trmnl`, `POST /api/trmnl/push`, `GET /api/trmnl/screen` and `maskWebhookUrl` from `server/src/app.ts`. U5 adds the device routes in their place.
- **Patterns to follow:** `Scheduler.tick`'s single-flight promise. `writeJsonAtomic` for the config rewrite.
- **Test scenarios:**
  - Covers AE1. Two ticks with equal readings at 18:00 and 18:10 keep one image name and the 18:00 title time.
  - Covers AE2. A tick that reads 41%, then one that reads 43% at 18:01, gives a new image name and the title time "Nov 26 18:01".
  - Covers AE7. With two sources, one failing on the second tick, the screen's rows keep the failing source's last good percent and show the other's new percent.
  - After a fresh start whose first reads all fail, with a source enabled, the screen has no image yet.
  - With no source enabled, a tick draws a screen with only the title bar.
  - With timers mocked, a tick that takes 20 seconds is followed by the next tick 40 seconds after it ends, and a tick that takes 70 seconds is followed at once.
  - A `config.json` holding keys other than `sources` loses them on load, keeps `sources`, and stays mode 0600.
- **Verification:** the tests and the typecheck pass, and `rg -n "webhook|pushInterval|liquid" server/src` finds nothing. Then run the server against the person's sources for ten minutes. Each source's `checkedAt` in `GET /api/sources` should advance about once a minute. If a source's read takes so long that its pace slips well past a minute, stop and bring that source's pace to the person. Check too that the sources' usage figures do not climb from the reads alone.

### U3. Keep the device registration

- **Goal:** a `DeviceStore` that holds the waiting device, the registered device and its key, and the last check-in.
- **Requirements:** R12, R13, R14, R15, R21, KTD6
- **Dependencies:** none
- **Files:**
  - Create `server/src/device.ts`.
  - Create `server/test/device.test.ts`.
- **Approach:**
  1. `noteSetupRequest(info)` returns the registration, key included, only for the registered MAC whose key has not been handed out, and marks it handed out. Any other request, the registered MAC's later ones included, fills the waiting slot and returns nothing (KTD6).
  2. `approve(mac)` succeeds only when `mac` matches the waiting slot. It replaces any registration with a new key and friendly ID whose key is not yet handed out, writes the file per KTD6 and clears the slot.
  3. `authorize(mac, token)` compares the token in constant time against the registered key.
  4. `recordCheckIn` keeps the time, battery voltage, RSSI, firmware and model.
  5. `publicView()` is the only shape that leaves the store for the dashboard, and it never holds the key.
- **Patterns to follow:** `server/src/instances.ts` and `ConfigStore` for loading, and `writeJsonAtomic` with mode 0600.
- **Test scenarios:**
  - Covers AE3. A setup request from an unknown MAC fills the waiting slot and returns no registration.
  - Approving the waiting MAC writes `device.json` with mode 0600 and returns no key in `publicView()`.
  - Approving a MAC that is not the waiting one fails and changes nothing.
  - Covers AE6. After approving MAC B over registered MAC A, `authorize(A, keyA)` fails and `authorize(B, keyB)` passes.
  - `authorize` fails for the right MAC with a wrong key, a missing key, and a key one character short.
  - A new store on the same data dir loads the registration, authorizes its key, and keeps whether the key was handed out.
  - A second setup request from the registered MAC after its key was handed out returns nothing, fills the waiting slot, and leaves `authorize` passing for the registered key.
  - MAC comparison ignores letter case.
- **Verification:** the tests pass, and no store output other than the setup answer carries the key.

### U4. Serve the device routes on the home network

- **Goal:** the device app per KTD1 answers `/api/setup`, `/api/display`, `/api/log` and `/images/:file`, and `server/src/index.ts` starts it next to the dashboard app.
- **Requirements:** R1, R2, R3, R4, R11, R12, R13, R16, KTD1, KTD4, KTD5
- **Dependencies:** U2, U3
- **Files:**
  - Create `server/src/device-app.ts`.
  - Modify `server/src/index.ts`.
  - Create `server/test/device-routes.test.ts`.
- **Approach:**
  1. `/api/setup`: the first request from a newly approved MAC gets `status: 200` with its `api_key`, `friendly_id` and an empty `image_url`. Every other request gets the waiting answer per KTD4 (KTD6).
  2. `/api/display`: an unauthorized request gets 401. An authorized request records the check-in and gets `status: 0`, `refresh_rate: 60` and `update_firmware: false`, plus `filename` and `image_url` per KTD5 once an image exists.
  3. `/images/:file`: an authorized request for the current or the previous image's name gets that PNG with `Content-Type: image/png` exactly, which the firmware needs to read it as a PNG. Anything else gets 401 or 404. The previous image stays available because the firmware shows an error screen when an image download fails, and a screen change can land between the device's display request and its image request.
  4. `/api/log`: answer 204 without reading usage data.
  5. Start the device app with `serve` on `0.0.0.0:8788` in `server/src/index.ts`, and log both addresses without any secret.
- **Patterns to follow:** `createApp`'s dependency object and `server/test/helpers.ts`'s `call`.
- **Test scenarios:**
  - Covers AE3. `GET /api/setup` with an unknown `ID` answers HTTP 200 with JSON `status: 404`, a message, and no `api_key`.
  - Covers F1. After approval, the first `GET /api/setup` with that `ID` returns `status: 200`, an `api_key` and a `friendly_id`. A second one returns `status: 404` and no `api_key`.
  - Covers F2. An authorized `GET /api/display` with `Host: 192.168.0.61:8788` returns `status: 0`, `refresh_rate: 60`, and `image_url` `http://192.168.0.61:8788/images/<filename>`.
  - Covers AE1. Two authorized display requests with no change in between return the same `filename`.
  - Covers AE4. `GET /api/display` with the registered `ID` and a wrong or missing `Access-Token` answers 401. The body holds no row name, percent or image URL.
  - `GET /images/<current>` with a good token returns the PNG bytes with `Content-Type: image/png`. With no token it answers 401. The previous image's name still answers 200, and an older name answers 404.
  - No answer from any device route has `status` 500 or 202, a `reset_firmware` key, or `update_firmware: true`.
  - Covers AE5. The device app answers 404 to `/api/sources`, `/api/sources/x/key`, `/api/debug` and `/api/device`.
  - Before the first image exists, an authorized display request returns `status: 0` with no `image_url`.
  - Running the device routes with console methods mocked logs no `Access-Token` or key value.
- **Verification:** the tests pass. With the server running, `curl` from the host to its LAN address on 8788 gets `/api/setup` answered. The same address on 8787 refuses the connection.

### U5. Dashboard API for the device and the host address

- **Goal:** local routes for the TRMNL page and the Preview page, plus host address detection.
- **Requirements:** R10, R15, R17, R20, R22, KTD6, KTD8
- **Dependencies:** U2, U3
- **Files:**
  - Create `server/src/host.ts`.
  - Modify `server/src/app.ts`.
  - Create `server/test/device-dashboard-routes.test.ts` and `server/test/host.test.ts`.
- **Approach:**
  1. `GET /api/device` returns `{ serverUrl, waiting, registered, lastCheckIn }` from `publicView()` and `host.ts`.
  2. `POST /api/device/approve` with `{ mac }` calls `DeviceStore.approve`. It answers 409 when the MAC is not the waiting one.
  3. `GET /api/device/screen` returns the rows, the title time and the image name. `GET /api/device/screen.png` returns the current PNG. Before the first image, the name is `null` and `screen.png` answers 404, and the Preview page says no screen is drawn yet.
  4. `host.ts` runs `route -n get default` through the existing process helper, so tests can inject a fake runner.
- **Patterns to follow:** `server/src/process.ts` for running a command. The `/api/*` Host middleware already in `createApp` covers the new routes.
- **Test scenarios:**
  - `GET /api/device` with a registration returns its MAC and friendly ID, and no field holds the key. Check this by searching the response text for the key.
  - `POST /api/device/approve` with the waiting MAC returns the new registration without its key. With another MAC it answers 409.
  - Covers AE5. A request with `Host: 192.168.0.61:8787` to `/api/device` answers 403.
  - `host.ts` given `interface: en0` and an `en0` IPv4 of `192.168.0.61` returns `http://192.168.0.61:8788`.
  - `host.ts` given no default route returns no address.
  - `GET /api/device/screen.png` returns `Content-Type: image/png` and the bytes `DeviceScreen` holds.
- **Verification:** the tests pass. On this Mac, `GET /api/device` shows the address that `ipconfig getifaddr en0` prints, with port 8788.

### U6. TRMNL and Preview pages

- **Goal:** the TRMNL page shows the server address, the waiting device with Approve, and the registered device. The Preview page shows the device image and its rows.
- **Requirements:** R10, R17, R18
- **Dependencies:** U5
- **Files:**
  - Rewrite `web/src/pages/Trmnl.tsx` and `web/src/pages/Preview.tsx`.
  - Modify `web/src/api.ts` (drop `PushResult`, `TrmnlSettings` and `Preview`, and add the device types).
- **Approach:**
  1. The TRMNL page has three cards. Server address: the URL with a line saying to enter it in the device's setup page or run the binding skill. Waiting device: its MAC, model and firmware, with Approve. When a device is already registered, the waiting card says that approving replaces it and names its MAC. Registered device: MAC, last check-in, battery voltage and RSSI.
  2. The TRMNL page refreshes `GET /api/device` every 5 seconds while it is open.
  3. The Preview page shows `<img src="/api/device/screen.png?v=<name>">` at 800×480 above the rows and title time from `GET /api/device/screen`.
  4. Use shadcn/ui defaults with no custom styling, per `CLAUDE.md`.
- **Patterns to follow:** today's `Trmnl.tsx` card and alert shape, and `Preview.tsx`'s Refresh action.
- **Test expectation:** none in the web package, which has no test runner. The server tests cover the routes, and U8's browser check covers the pages.
- **Verification:** `npm --prefix web run build` and `npm --prefix web run lint` pass. In the dashboard, the TRMNL page shows the server address, and Preview shows the drawn image.

### U7. Binding skill

- **Goal:** a project skill that binds the device to the Mac it runs on, per KTD9 and KTD10.
- **Requirements:** R23, R24, R25, R26, R27, R28, KTD9, KTD10
- **Dependencies:** U4, U5
- **Files:**
  - Create `.claude/skills/bind-trmnl-device/SKILL.md`.
  - Create `.claude/skills/bind-trmnl-device/scripts/bind-device.sh`.
  - Create `server/test/bind-device.test.ts`, which runs the script with stub commands on `PATH`. It catches control-flow faults such as a skipped return. It cannot prove that macOS really switches networks.
- **Approach:**
  1. `SKILL.md` steps: check that the server answers `GET /api/device` and that `ardia` works. Read `serverUrl`. Ask the person to long-press the button and type the network name the device shows. Run the script once, with a shell timeout above the script's total budget. Then approve per KTD10 and ask for the short press. Report whether a check-in arrived within a few minutes.
  2. Script steps: validate the network name against `TRMNL-` plus six hex digits. Set the trap that runs the network return. Join the network. Wait for `http://4.3.2.1/device-settings`. Save an empty server, then drive the page with `ardia browse` in a session that closes its tabs. Run the return per KTD9. Print one result line.
  3. The skill says before it starts that the Mac goes offline for about a minute, that macOS may show a captive network window, and that the device restarts.
- **Patterns to follow:** the user-level `ardia` skill's `ARDIA_BACKGROUND=1 ardia browse` usage and its batch form. `CLAUDE.md`'s rule to stop processes by PID or port.
- **Test scenarios:**
  - The script given `TRMNL-ZZ` or an empty name exits non-zero before touching the network.
  - With `networksetup` and `ardia` replaced by stubs on `PATH` that log their arguments, a run with a failing `ardia` step still runs the return. Covers AE10.
  - With the same stubs, a run posts the empty server before the `ardia` steps and posts `/exit` in the return.
  - With the stubs failing the `ardia` save after the empty save, the trap posts `serverUrl` to `/settings` before `/exit`, and the result line says to run the skill again.
  - With the stubs reporting a default route through `4.3.2.1` and no interface holding `serverUrl`'s address, the script does not report the Mac as back, and it turns Wi-Fi off and on.
- **Execution note:** test the script's control flow with stubbed `networksetup`, `ardia` and `curl` on `PATH`. The real network switch is proved only by the person's run in the merge gate.
- **Verification:** the stub runs pass. `SKILL.md` names its trigger, its prerequisites and the person's three actions: the long press, the MAC confirmation and the short press.

### U8. Docs and end-to-end check

- **Goal:** the runbook, `CLAUDE.md` and `README.md` describe the device server and the skill, and the whole path works on the host without the real device.
- **Requirements:** R19, R20, plus a check of R10, R11 and R17 end to end
- **Dependencies:** U1–U7
- **Files:**
  - Rewrite `docs/runbooks/deploy-to-trmnl.md`.
  - Modify `CLAUDE.md` and `README.md`.
  - Modify `.gitignore` (the `server/data/` comment names the device registration in place of the webhook URL).
- **Approach:**
  1. Runbook steps: start the server and the dashboard on the host Mac. Add the sources. Allow incoming connections for Node if macOS asks. Bind with the skill, or by hand through the setup page's Advanced, then Server. Approve. Confirm the first screen. Move to another Mac by repeating the binding there.
  2. `CLAUDE.md`: update the summary and the Map for `device-app.ts`, `device.ts`, `device-screen.ts`, `screen.ts`, `bdf.ts`, `bitmap.ts`, `host.ts` and the skill. Apply the guardrail changes listed in Changes to Existing Contracts. Change the finish-line examples from the push to the device check-in.
  3. Then fake a device from the host with `curl` against the LAN address: setup, approve in the dashboard, setup again, display, image. Check the Preview page in the browser.
- **Test expectation:** none. These are docs, and the check is the end-to-end run.
- **Verification:** the `curl` device run gets an 800×480 1-bit PNG whose name matches the Preview page. The docs mention no webhook, push interval or Liquid template.

---

## Verification Contract

| Gate | Command or check | Applies to |
|---|---|---|
| Server tests | `npm --prefix server test` | U1–U5, and U7's stubbed script runs |
| Server types | `npm --prefix server run typecheck` | U1–U5 |
| Dashboard build | `npm --prefix web run build` | U6 |
| Dashboard lint | `npm --prefix web run lint` | U6 |
| Read pace | `checkedAt` advances about once a minute over ten minutes of a real run | U2 |
| End to end on the host | the `curl` device run and the Preview page check in U8 | U8 |
| Real device | the person's F4 run in the merge gate, including that an unchanged check-in does not redraw | whole plan |

There is no CI. Run every gate on the exact head before each push, per `CLAUDE.md`.

---

## Definition of Done

- Every gate in the Verification Contract passes on the final head, except the real-device run. The pull request records that run as pending until the person reports it.
- `rg -n "webhook|pushInterval|liquidjs|full\\.liquid|MAX_PAYLOAD_BYTES" server web docs CLAUDE.md README.md` finds matches only under `docs/plans/`.
- No device route answer can carry `status: 500`, `status: 202`, `reset_firmware` or `update_firmware: true`, and a test proves it.
- The device key appears in no log line or dashboard response, and a test proves it.
- Abandoned attempts, debug logging and stray files are removed from the diff.
- Per unit: each unit's Verification line holds.
