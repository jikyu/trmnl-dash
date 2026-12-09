import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tempDir } from './helpers.ts';

const SCRIPT = new URL('../../.claude/skills/bind-trmnl-device/scripts/bind-device.sh', import.meta.url).pathname;
const SERVER = 'http://192.168.0.61:8788';

// Stand-ins for the commands the script runs. Each logs its arguments, one call per line, to calls.log.
const STUBS: Record<string, string> = {
  networksetup: `
echo "networksetup $*" >> "$STUB_DIR/calls.log"
if [ "$1" = -listallhardwareports ]; then printf 'Hardware Port: Wi-Fi\\nDevice: en0\\n'; fi
if [ "$1" = -setairportpower ] && [ "$3" = on ] && [ -n "\${BACK_AFTER_TOGGLE:-}" ]; then touch "$STUB_DIR/back"; fi
exit 0`,
  curl: `
url=''; data=''
while [ $# -gt 0 ]; do case "$1" in -d) data="$2"; shift 2;; http*) url="$1"; shift;; *) shift;; esac; done
echo "curl $url $data" >> "$STUB_DIR/calls.log"
case "$url" in
  */device-settings) printf '{"api_url":"%s"}' "$(cat "$STUB_DIR/api_url")";;
  */settings) printf '%s' "$data" | sed -E 's/.*"server":"([^"]*)".*/\\1/' > "$STUB_DIR/api_url";;
esac
exit 0`,
  ardia: `
echo "ardia $*" >> "$STUB_DIR/calls.log"
if [ "\${ARDIA_FAIL:-}" = 1 ]; then exit 1; fi
if [ "\${ARDIA_TERM:-}" = 1 ] && [ "$4" = batch ]; then kill -TERM "$PPID"; exec /bin/sleep 30; fi
if [ "\${ARDIA_CLOSE_HANGS:-}" = 1 ] && [ "$4" = close ]; then exec /bin/sleep 30; fi
for arg in "$@"; do case "$arg" in "fill #set-server "*) echo "\${arg#fill #set-server }" > "$STUB_DIR/api_url";; esac; done
exit 0`,
  ifconfig: `[ -f "$STUB_DIR/back" ] || [ -n "\${ADDRESS_KEPT:-}" ] && echo "	inet 192.168.0.61 netmask 0xffffff00 broadcast 192.168.0.255"; exit 0`,
  route: `if [ -f "$STUB_DIR/back" ]; then echo "    gateway: 192.168.0.1"; else echo "    gateway: 4.3.2.1"; fi`,
  sleep: 'exit 0',
};

function run(args: string[], env: Record<string, string> = {}, { back = true } = {}) {
  const dir = tempDir();
  for (const [name, body] of Object.entries(STUBS)) {
    writeFileSync(join(dir, name), `#!/bin/bash\n${body}\n`);
    chmodSync(join(dir, name), 0o755);
  }
  writeFileSync(join(dir, 'api_url'), 'http://192.168.0.40:8788');
  if (back) writeFileSync(join(dir, 'back'), '');
  const result = spawnSync('/bin/bash', [SCRIPT, ...args], {
    env: { PATH: `${dir}:/usr/bin:/bin`, STUB_DIR: dir, ...env },
    encoding: 'utf8',
    timeout: 20_000,
  });
  const log = existsSync(join(dir, 'calls.log')) ? readFileSync(join(dir, 'calls.log'), 'utf8').trim().split('\n') : [];
  return { status: result.status, out: result.stdout, calls: log, apiUrl: readFileSync(join(dir, 'api_url'), 'utf8').trim() };
}

const index = (calls: string[], prefix: string) => calls.findIndex((c) => c.startsWith(prefix));

test('a malformed network name stops before touching the network', () => {
  for (const name of ['TRMNL-ZZ', '', 'Home-Wi-Fi']) {
    const { status, calls, out } = run([name, SERVER]);
    assert.notEqual(status, 0);
    assert.match(out, /not a setup network name/);
    assert.deepEqual(calls, []);
  }
});

test('a run clears the server, sets it in the page, then leaves the setup network', () => {
  const { status, calls, out, apiUrl } = run(['TRMNL-A1B2C3', SERVER]);
  assert.equal(status, 0, out);
  assert.match(out, /^bound: the device now uses http:\/\/192\.168\.0\.61:8788/);
  assert.equal(apiUrl, SERVER);
  const cleared = calls.indexOf('curl http://4.3.2.1/settings {"server":""}');
  assert.ok(cleared >= 0, calls.join('\n'));
  assert.ok(index(calls, 'networksetup -setairportnetwork en0 TRMNL-A1B2C3') < cleared);
  assert.ok(cleared < index(calls, 'ardia browse --session bind-trmnl-device batch'));
  assert.ok(index(calls, 'ardia browse --session bind-trmnl-device close') > 0);
  assert.ok(index(calls, 'curl http://4.3.2.1/exit') > cleared);
  assert.equal(index(calls, 'networksetup -setairportpower'), -1);
});

test('a failed Ardia step still puts the server back, exits the setup page and returns the Mac', () => {
  const { status, calls, out, apiUrl } = run(['TRMNL-A1B2C3', SERVER], { ARDIA_FAIL: '1' });
  assert.notEqual(status, 0);
  assert.match(out, /^failed: Ardia could not set the server.*Run the skill again\./);
  assert.equal(apiUrl, SERVER);
  const restored = calls.lastIndexOf(`curl http://4.3.2.1/settings {"server":"${SERVER}"}`);
  assert.ok(restored > 0, calls.join('\n'));
  assert.ok(restored < index(calls, 'curl http://4.3.2.1/exit'));
});

test('a default route through the setup network does not count as back, so Wi-Fi is turned off and on', () => {
  const stuck = run(['TRMNL-A1B2C3', SERVER], {}, { back: false });
  assert.notEqual(stuck.status, 0);
  assert.match(stuck.out, /did not get back onto its network/);
  assert.ok(index(stuck.calls, 'networksetup -setairportpower en0 off') > 0);
  assert.ok(index(stuck.calls, 'networksetup -setairportpower en0 on') > 0);

  const routedThroughSetup = run(['TRMNL-A1B2C3', SERVER], { ADDRESS_KEPT: '1' }, { back: false });
  assert.notEqual(routedThroughSetup.status, 0);
  assert.ok(index(routedThroughSetup.calls, 'networksetup -setairportpower en0 off') > 0);

  const recovered = run(['TRMNL-A1B2C3', SERVER], { BACK_AFTER_TOGGLE: '1' }, { back: false });
  assert.equal(recovered.status, 0, recovered.out);
  assert.match(recovered.out, /^bound:/);
});

test("a run the agent's timeout stops still puts the server back and returns the Mac", () => {
  // The Ardia stand-in sends the script the SIGTERM a shell timeout would, then hangs, as a stuck browser
  // command would. The run must not wait for it.
  const started = Date.now();
  const { status, out, calls, apiUrl } = run(['TRMNL-A1B2C3', SERVER], { ARDIA_TERM: '1' });
  const elapsedMs = Date.now() - started;
  assert.notEqual(status, 0);
  assert.match(out, /^failed: the run was interrupted\. The Mac is back on its network/);
  assert.equal(apiUrl, SERVER);
  assert.ok(index(calls, 'curl http://4.3.2.1/exit') > 0);
  assert.ok(elapsedMs < 10_000, `the run waited ${elapsedMs} ms for the hung browser command`);
});

test('a stuck Ardia close neither holds the Mac on the setup network nor the result', () => {
  const started = Date.now();
  const { status, out, calls } = run(['TRMNL-A1B2C3', SERVER], { ARDIA_CLOSE_HANGS: '1' });
  const elapsedMs = Date.now() - started;
  assert.equal(status, 0, out);
  assert.match(out, /^bound:/);
  assert.ok(index(calls, 'curl http://4.3.2.1/exit') < index(calls, 'ardia browse --session bind-trmnl-device close'), calls.join('\n'));
  assert.ok(elapsedMs < 10_000, `the run waited ${elapsedMs} ms for the stuck close`);
});
