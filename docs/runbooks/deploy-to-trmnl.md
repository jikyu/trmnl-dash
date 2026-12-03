# Deploy to a TRMNL device

Use this runbook to load TRMNL Dash onto a TRMNL device. Follow it the first time and again whenever `trmnl/full.liquid` or the payload changes. A deploy has four parts. You run the server and the dashboard on this Mac. You keep a TRMNL private plugin whose Full layout matches `trmnl/full.liquid`. You give the dashboard that plugin's webhook URL. Then you push once and confirm the device received the screen.

## Before you start

- A Mac with Node and npm. TRMNL Dash keeps Admin keys in the macOS Keychain, so it runs on macOS only.
- A TRMNL Developer Edition device. Private plugin webhooks answer 403 for other devices.
- A browser signed in to trmnl.com.
- Each CLI you want on the device, already signed in on this Mac: `claude`, `codex` or `agy`.

## 1. Start the server and the dashboard

The first time, install each package:

```bash
npm --prefix server install
```

```bash
npm --prefix web install
```

Start the server. It listens on `127.0.0.1:8787` and runs the push loop, so leave it running for as long as the device should get new readings:

```bash
npm --prefix server start
```

In a second terminal, start the dashboard and open http://localhost:5173:

```bash
npm --prefix web run dev
```

To stop either one, stop its process by PID or port, not by process name.

## 2. Check the sources and the payload

On the dashboard's Sources tab, add each source you want on the device. Each source card should say "Working". Click Test on a card to read it again.

Check the merge variables the server will push:

```bash
curl -s http://127.0.0.1:8787/api/trmnl/preview
```

`tooLarge` must be `false`, and `bytes` must be under `limit` (5,000). The dashboard's Preview tab draws the screen from the same merge variables.

## 3. Create the private plugin (first deploy only)

Skip this step if the TRMNL Dash private plugin already exists on the account. Plugins → Private Plugin lists the account's private plugins.

1. On trmnl.com, open Plugins → Private Plugin. If the account already has private plugins, click **Add new**.
2. Set Strategy to **Webhook**.
3. Set Name to **TRMNL Dash**.
4. Leave Framework CSS version on 3.4.x, which `trmnl/full.liquid` is written for. Leave every other field as it is.
5. Click Save. TRMNL creates the plugin and adds it to the device's playlist. Until you add markup, the plugin shows "No layout yet" and TRMNL skips its renders.

## 4. Load the markup

1. On the plugin's page, click **Edit Markup** and choose the **Full** tab.
2. Replace the editor's contents with all of `trmnl/full.liquid`. TRMNL adds the `view` wrapper itself. Leave the Half and Quadrant layouts empty.
3. Click Save.
4. Reload the editor and confirm that the saved markup matches the file exactly. An agent can compare the SHA-256 of the saved markup with that of the file:

   ```bash
   shasum -a 256 trmnl/full.liquid
   ```

   A code editor can add indentation or close tags while you type. If the saved markup differs from the file, paste it again.

## 5. Give the dashboard the webhook URL

1. On the plugin's page, copy the **Webhook URL**. It looks like `https://trmnl.com/api/custom_plugins/<plugin UUID>`.
2. On the dashboard's TRMNL tab, paste it into Webhook URL and click Save.
3. Confirm that the server stored it:

   ```bash
   curl -s http://127.0.0.1:8787/api/trmnl
   ```

   `webhookUrl` should end in `••••` and the last four characters of the plugin UUID.

The webhook URL is a secret. Paste it only into the dashboard. Keep it out of chat, shell commands, commits and logs. The server keeps it in `server/data/config.json`, which is gitignored.

Skip this step on a later deploy if the plugin and its webhook URL have not changed.

## 6. Push

On the dashboard's TRMNL tab, click **Push now**. It should say "Pushed N bytes."

Push now sends the current rows even when they have not changed. After that, the server pushes on its own every push interval, and only when the rows changed. TRMNL accepts 12 pushes an hour, so push once and do not retry in a loop:

- **422:** TRMNL found the payload too large. Turn a source off and push again.
- **429:** TRMNL rate limited the push. The server holds pushes until the next hour.
- **403:** the device is not a Developer Edition device.

## 7. Render the screen on TRMNL

1. Open the plugin's markup editor. Its Full preview should draw the pushed rows and the title bar "AI usage" with the push time.
2. On the Playlist page, open the TRMNL Dash item's **⋮** menu and click **Refresh now**. TRMNL renders the screen right away instead of waiting for its next render, and the item's thumbnail fills in.

## 8. Confirm the device shows it

The device shows the plugin at its next check-in, in turn with the playlist's other items. On the device's page, Device Info says "Next check-in in N minutes", and Battery & Sleep sets how often the device checks in.

After that check-in, open the device's Timeline, linked from "Why?" next to the check-in time. The deploy is done when the timeline shows **Delivered · TRMNL Dash · Screen sent to device**.

To update a deployed plugin later, run steps 1, 2, 4, 6, 7 and 8. Run step 4 only when `trmnl/full.liquid` changed.

## Troubleshooting

- **Timeline says "Render skipped — markup not complete".** The plugin has no saved Full markup. Repeat step 4.
- **Playlist item says "Not rendered yet".** TRMNL renders a webhook plugin only when data arrives. Push, then click Refresh now.
- **trmnl.com opens on its sign-in page.** That browser profile is not signed in. Use a browser that is signed in to the TRMNL account that owns the device.
