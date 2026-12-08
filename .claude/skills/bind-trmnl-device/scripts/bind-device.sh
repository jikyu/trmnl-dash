#!/bin/bash
# Binds a TRMNL device to this Mac's TRMNL Dash server through the device's setup page.
#
# Usage: bind-device.sh <setup-network-name> <server-url>
#   setup-network-name  the network the device shows after a long press, such as TRMNL-A1B2C3
#   server-url          this Mac's server address from the TRMNL page, such as http://192.168.0.61:8788
#
# The Mac leaves its network while it is on the device's open setup network, so this script runs the whole
# stretch without the agent. Whatever happens, a trap returns the Mac to the network it started on and
# prints one result line. A watchdog stops the work on the setup network after WORK_BUDGET_SECONDS, and the
# return's own waits are bounded, so a run ends within about four minutes. The script never reads, asks
# for or stores a Wi-Fi password.

set -u

SETUP_PAGE=http://4.3.2.1
SETUP_GATEWAY=4.3.2.1
ARDIA_SESSION=bind-trmnl-device
JOIN_WAIT_SECONDS=30
# Waited once before and once after turning Wi-Fi off and on.
RETURN_WAIT_SECONDS=45
WORK_BUDGET_SECONDS=120

network_name=${1:-}
server_url=${2:-}

if ! [[ $network_name =~ ^TRMNL-[0-9A-Fa-f]{6}$ ]]; then
  echo "failed: '$network_name' is not a setup network name. It looks like TRMNL-A1B2C3, as the device screen shows it."
  exit 2
fi
if ! [[ $server_url =~ ^http://([0-9]+\.[0-9]+\.[0-9]+\.[0-9]+):[0-9]+$ ]]; then
  echo "failed: '$server_url' is not a server address like http://192.168.0.61:8788."
  exit 2
fi
server_ip=${BASH_REMATCH[1]}

wifi=$(networksetup -listallhardwareports | awk '/^Hardware Port: Wi-Fi$/ { getline; print $2; exit }')
if [ -z "$wifi" ]; then
  echo "failed: this Mac has no Wi-Fi interface."
  exit 2
fi

joined=0
cleared=0
saved=0
ardia_used=0
reason=''

setup_settings() { curl -sf -m 3 "$SETUP_PAGE/device-settings"; }
save_server() { curl -sf -m 5 -X POST -H 'content-type: application/json' -d "{\"server\":\"$1\"}" "$SETUP_PAGE/settings" > /dev/null; }

# Back means this Mac holds its server address again and its default route no longer goes through the
# setup network, which also gives the Mac a default route.
is_back() {
  ifconfig | grep -q "inet $server_ip " || return 1
  local gateway
  gateway=$(route -n get default 2> /dev/null | awk '/gateway:/ { print $2 }')
  [ -n "$gateway" ] && [ "$gateway" != "$SETUP_GATEWAY" ]
}

wait_back() {
  for _ in $(seq "$RETURN_WAIT_SECONDS"); do
    is_back && return 0
    sleep 1
  done
  is_back
}

# Closes the session's tab after the network return, and gives up after five seconds, so a stuck Ardia can
# neither keep the Mac on the setup network nor hold the result line.
close_ardia() {
  ARDIA_BACKGROUND=1 ardia browse --session "$ARDIA_SESSION" close > /dev/null 2>&1 &
  local pid=$!
  for _ in 1 2 3 4 5; do
    kill -0 "$pid" 2> /dev/null || return 0
    sleep 1
  done
  kill "$pid" 2> /dev/null
}

finish() {
  local status=$?
  trap - EXIT INT TERM USR1
  [ -n "${watchdog:-}" ] && kill "$watchdog" 2> /dev/null
  [ -n "${ardia_pid:-}" ] && kill "$ardia_pid" 2> /dev/null
  local back=1
  if [ "$joined" = 1 ]; then
    # A run that cleared the server but did not save the new one puts this address back, so the device never
    # restarts with no server and falls back to TRMNL's cloud.
    if [ "$cleared" = 1 ] && [ "$saved" = 0 ]; then save_server "$server_url"; fi
    # Save and Connect: the device closes its setup network and restarts onto its saved Wi-Fi.
    curl -s -m 5 -X POST "$SETUP_PAGE/exit" > /dev/null
    if ! wait_back; then
      networksetup -setairportpower "$wifi" off
      sleep 2
      networksetup -setairportpower "$wifi" on
      wait_back || back=0
    fi
    networksetup -removepreferredwirelessnetwork "$wifi" "$network_name" > /dev/null 2>&1 ||
      echo "note: macOS kept $network_name in the preferred networks. Remove it in System Settings, Wi-Fi."
  fi
  [ "$ardia_used" = 1 ] && close_ardia
  if [ "$back" = 0 ]; then
    echo "failed: the Mac did not get back onto its network. Pick it in the Wi-Fi menu.${reason:+ Before that: $reason}"
    exit 1
  fi
  if [ "$status" = 0 ] && [ "$saved" = 1 ]; then
    echo "bound: the device now uses $server_url and is restarting. Approve it in TRMNL Dash."
    exit 0
  fi
  echo "failed: ${reason:-the run stopped early}. The Mac is back on its network. Run the skill again."
  exit 1
}

trap finish EXIT
trap 'reason="the run was interrupted"; exit 130' INT TERM
trap 'reason="the run took longer than $WORK_BUDGET_SECONDS seconds on the setup network"; exit 124' USR1

# /bin/sleep by full path, and output to /dev/null so a leftover sleep holds no pipe open after the script ends.
(/bin/sleep "$WORK_BUDGET_SECONDS" && kill -USR1 $$) > /dev/null 2>&1 &
watchdog=$!

joined=1
if ! networksetup -setairportnetwork "$wifi" "$network_name" > /dev/null; then
  reason="could not join $network_name"
  exit 1
fi

reached=0
for _ in $(seq "$JOIN_WAIT_SECONDS"); do
  if setup_settings > /dev/null; then reached=1; break; fi
  sleep 1
done
if [ "$reached" = 0 ]; then
  reason="the setup page at $SETUP_PAGE did not answer. Long-press the button again so the device shows $network_name"
  exit 1
fi

# An empty server makes the device drop its key whatever it held, so it asks this host for a new one.
cleared=1
if ! save_server ''; then
  reason='the setup page refused the cleared server'
  exit 1
fi

# Ardia runs in the background and the script waits on it, because bash runs a trap only after a foreground
# command returns, and a stuck browser command would otherwise hold off the watchdog and the return.
ardia_used=1
ARDIA_BACKGROUND=1 ardia browse --session "$ARDIA_SESSION" batch --bail \
  "open $SETUP_PAGE/#server" \
  'wait 2000' \
  "fill #set-server $server_url" \
  'click #view-server .btn-primary' \
  'wait 1000' > /dev/null &
ardia_pid=$!
if ! wait "$ardia_pid"; then
  ardia_pid=''
  reason='Ardia could not set the server in the setup page'
  exit 1
fi
ardia_pid=''

if ! setup_settings | grep -q "\"api_url\":\"$server_url\""; then
  reason='the setup page did not keep the new server'
  exit 1
fi
saved=1
exit 0
