# Deploy to a TRMNL device

Use this runbook to show TRMNL Dash on a TRMNL device. TRMNL Dash is the device's own server: the device checks in with a Mac on your home network every minute and downloads the screen that Mac drew. Nothing goes through TRMNL's cloud.

A deploy has four parts. You run the server and the dashboard on one Mac. You point the device at that Mac. You approve the device in the dashboard. Then you confirm the first screen arrived. To move the device to another Mac later, repeat the deploy on that Mac.

## Before you start

- A Mac on the home network with Node and npm. TRMNL Dash keeps Admin keys in the macOS Keychain, so it runs on macOS only. The Mac must stay awake and on the network for the device to get new screens.
- A TRMNL device on the same home network, with firmware whose setup page has Advanced, then Server.
- Each CLI you want on the device, already signed in on this Mac: `claude`, `codex` or `agy`.
- For the binding skill: Ardia, with Settings, "Let the ardia command control Ardia" turned on. Without it, bind by hand.

## 1. Start the server and the dashboard

The first time, install each package:

```bash
npm --prefix server install
```

```bash
npm --prefix web install
```

Start the server and leave it running for as long as the device should get new screens:

```bash
npm --prefix server start
```

It runs two listeners. The dashboard's API answers only this Mac, on `127.0.0.1:8787`. The device's routes answer the home network on port 8788. If macOS asks whether Node may accept incoming network connections, click Allow; otherwise the device cannot reach the Mac.

In a second terminal, start the dashboard and open http://localhost:5173:

```bash
npm --prefix web run dev
```

To stop either one, stop its process by PID or port, not by process name.

## 2. Add the sources

On the dashboard's Sources tab, add each source you want on the device. Each source card should say "Working". Click Test on a card to read it again.

The server reads every enabled source once a minute and draws a new screen only when a row changed. The Preview tab shows the image the device gets next and the rows it was drawn from.

## 3. Point the device at this Mac

The TRMNL tab shows the server address, such as `http://192.168.0.61:8788`. It is worked out from this Mac's current network address, so check it again if the Mac moved to another network.

**With the skill.** Ask Claude Code in this repository to bind the TRMNL device to this Mac. The `bind-trmnl-device` skill asks you to hold the device's button until it shows its setup network, and to type that network's name. It then takes this Mac onto the device's setup network for about a minute, sets the server, returns the Mac to its own network, and goes on to step 4 with you. The Mac has no internet while it is on the setup network, and macOS may open a captive network window, which you can close.

**By hand.**

1. Hold the device's button for about five seconds, until the screen shows a network name such as `TRMNL-A1B2C3`.
2. Join that network from a phone or computer. Its setup page opens, or open http://4.3.2.1.
3. Open Advanced, then Server. Clear the field and Save, then open Server again, enter the address from the TRMNL tab, and Save. Clearing first makes the device drop the key it held, so it asks this Mac for a new one even when the address did not change.
4. Go back and choose Save and Connect, or Exit. The device restarts onto its saved Wi-Fi.

## 4. Approve the device

After it restarts, the device asks this Mac for a key and shows "Approve this device in TRMNL Dash." The TRMNL tab shows it under Waiting device with its MAC address. The last six hex digits of the MAC match the setup network's name: `TRMNL-A1B2C3` belongs to a MAC ending `A1:B2:C3`. Check that they match, then click Approve.

Only one device holds a key. Approving a device while another is registered replaces it, and the old one stops getting screens.

Press the device's button once, briefly. It asks again at once instead of after five minutes, gets its key, and downloads the first screen.

## 5. Confirm the first screen

The deploy is done when the device shows the "AI usage" screen and the TRMNL tab's Registered device shows a last check-in after the approval, with the battery voltage and signal. The screen on the device should match the Preview tab.

After that, the device checks in every minute. When the rows have not changed, it gets the same image name and does not redraw.

## Troubleshooting

- **The TRMNL tab says no home-network address was found.** The Mac has no default route. Connect it to Wi-Fi or Ethernet.
- **No device appears under Waiting device.** The device cannot reach the Mac. Check that it is on the same network, that macOS allowed Node's incoming connections (System Settings, Network, Firewall), and that the server address on the device matches the TRMNL tab. The device asks again every five minutes, or at once after a short press.
- **The device shows an error screen after approval.** It got its key but could not download the image. Check that the server is still running, then press the button once.
- **The binding skill printed `failed:`.** The Mac is back on its own network and the device kept a server address it can use. Run the skill again, or bind by hand.
- **The device went back to TRMNL's cloud.** Its server field was saved empty. Repeat step 3.
