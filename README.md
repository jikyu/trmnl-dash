# TRMNL Dash

See your AI plan usage and API spend on your [TRMNL](https://trmnl.com/) device, served from a Mac on your home network.

## What it reads

- **Subscriptions**, through each official CLI and its own sign-in: Claude Code, OpenAI Codex and Google Antigravity. TRMNL Dash never touches a CLI's sign-in token.
- **API orgs**, through each provider's Admin API: Anthropic and OpenAI month-to-date spend. You paste an Admin key in the dashboard, and it is kept in the macOS Keychain.

The device key and the Admin keys are the only secrets. The device key stays in the server's gitignored data folder, and Admin keys stay in the Keychain; neither is ever shown back or logged.

TRMNL Dash runs on macOS only.

## How the device gets its screen

TRMNL Dash is the device's own server. Any Mac on the home network can run it. The server reads each source once a minute, draws the 800×480 screen as a 1-bit PNG, and serves it to the device when the device checks in. Nothing goes through TRMNL's cloud. The dashboard's API answers only the Mac itself; the home network reaches only the device's routes, and only the approved device gets a screen.

## Web dashboard

A simple web dashboard (React + Vite) adds and manages sources, shows the server address for the device and approves it, previews the image the device gets, and has a debug view of everything each source captured.

## Deploy to a TRMNL device

[docs/runbooks/deploy-to-trmnl.md](docs/runbooks/deploy-to-trmnl.md) walks through starting the server and the dashboard, pointing the device at the Mac by hand or with the `bind-trmnl-device` skill, approving it, and confirming the device shows the screen.

## License

[MIT](LICENSE)
