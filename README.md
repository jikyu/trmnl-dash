# TRMNL Dash

See your AI plan usage and API spend on your [TRMNL](https://trmnl.com/) device.

## What it reads

- **Subscriptions**, through each official CLI and its own sign-in: Claude Code, OpenAI Codex and Google Antigravity. TRMNL Dash never touches a CLI's sign-in token.
- **API orgs**, through each provider's Admin API: Anthropic and OpenAI month-to-date spend. You paste an Admin key in the dashboard, and it is kept in the macOS Keychain.

TRMNL Dash runs on macOS only.

## Web dashboard

A simple web dashboard (React + Vite) adds and manages sources, sets the TRMNL webhook, previews what the device shows, and has a debug view of everything each source captured.

## License

[MIT](LICENSE)
