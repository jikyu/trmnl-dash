---
name: bind-trmnl-device
description: Bind the TRMNL device to the TRMNL Dash server running on this Mac, by joining the device's setup network and setting its server through the setup page with Ardia, then approving it in the dashboard. Use when the person asks to bind, pair, connect or move the TRMNL device to this Mac or this server.
---

# Bind the TRMNL device to this Mac

The device keeps one server address and the key that server gave it. Binding points it at this Mac's TRMNL Dash server and has it ask for a new key, which the person approves here. The same steps move the device from another Mac.

The person does three things: a long press on the device's button, a confirmation of the device's MAC address, and a short press after approval. Everything else is yours.

## Before you start

1. The server answers: `curl -s http://127.0.0.1:8787/api/device`. Read `serverUrl` from it. If the server is not running, ask the person to start it (`npm --prefix server run dev`) and stop. If `serverUrl` is `null`, this Mac has no home-network address: ask the person to connect it to Wi-Fi or Ethernet, and stop.
2. Ardia works: `ARDIA_BACKGROUND=1 ardia browse session` exits 0. If not, ask the person to open Ardia and turn on Settings, "Let the ardia command control Ardia", and stop.
3. Tell the person, before anything changes:
   - This Mac leaves its Wi-Fi network for about a minute to reach the device's setup network, so the internet is gone meanwhile, and this session may not answer.
   - macOS may open a captive network window for the setup network. They can close it.
   - The device restarts at the end.

## Steps

1. Ask the person to hold the device's button for about five seconds until the screen shows the setup network, then to type the network name it shows, such as `TRMNL-A1B2C3`.
2. Run the script once, in the foreground, with a timeout of 300 seconds, which is above the script's own limit of about four minutes:

   ```sh
   .claude/skills/bind-trmnl-device/scripts/bind-device.sh <network-name> <serverUrl>
   ```

   It joins the setup network, clears the device's server so the device drops its old key, sets `serverUrl` in the setup page through Ardia in a background tab, closes that tab, and returns the Mac to its network whatever happens. It prints one line starting `bound:` or `failed:`. On `failed:`, tell the person the line and stop: they can run the skill again. Do not run it twice in a row without them.
3. Poll `GET http://127.0.0.1:8787/api/device` every five seconds for up to five minutes, until `waiting` holds a device whose MAC address ends with the six hex digits of the network name. For `TRMNL-A1B2C3`, the MAC ends `A1:B2:C3`. Ignore a waiting device that does not match, and keep polling.
4. Show the person the waiting MAC address beside the network name they typed and ask them to confirm it is their device. Approve only after they say yes:

   ```sh
   curl -s -X POST http://127.0.0.1:8787/api/device/approve -H 'content-type: application/json' -d '{"mac":"<MAC>"}'
   ```

   A 409 answer means the device is no longer waiting. Go back to step 3.
5. Ask the person to press the device's button once, briefly. The device then asks again at once instead of after five minutes, gets its key and shows the usage screen.
6. Poll `GET /api/device` for up to three minutes until `lastCheckIn` appears with a time after the approval. Report the result: the screen is bound, or no check-in arrived, with the runbook's troubleshooting section, `docs/runbooks/deploy-to-trmnl.md`.

## Rules

- Never type, ask for, or store a Wi-Fi password. The setup network is open.
- Never use any browser but Ardia, and never raise its window or switch its visible tab. The script's Ardia session closes the tab it opened.
- Never print the device key. Neither the script nor the dashboard API shows it.
- Stop the run by its process ID, never by process name.
