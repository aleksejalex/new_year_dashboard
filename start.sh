#!/usr/bin/env bash
# Starts the New Year dashboard and prints a link to open in any browser. Ctrl+C in this terminal stops it.
#   bash start.sh                 prints the link
#   bash start.sh --fullscreen    also opens a browser full screen (close it with Alt+F4)
#   bash start.sh --offline       rehearsal without internet
#   bash start.sh --no-phones     only for this computer: no QR code, no access from the network
#   BROWSER_CMD="firefox" bash start.sh --fullscreen   choose the browser
cd "$(dirname "$(readlink -f "$0")")" || exit 1
PORT="${PORT:-2027}"; URL="http://localhost:$PORT"; PROFILE="$PWD/cache/browser"
FULL=; LAN=1; ARGS=()
for a in "$@"; do case "$a" in --fullscreen|--full) FULL=1 ;; --no-phones) LAN= ;; *) ARGS+=("$a") ;; esac; done
mkdir -p "$PROFILE"

for p in python3 python; do
  "$p" -c 'import sys, ssl; sys.exit(sys.version_info < (3, 9))' 2>/dev/null && { PY=$p; break; }
done
[ -n "${PY:-}" ] || { echo "Python 3.9 or newer with SSL support is needed."; exit 1; }

healthy() { "$PY" -c "import urllib.request as u; u.urlopen('$URL/api/time', timeout=2)" 2>/dev/null; }

if healthy; then
  echo "Server is already running."
else
  # Keeps the server alive: if it ever stops, it is started again.
  ( trap 'kill $child 2>/dev/null; exit' TERM INT
    while true; do "$PY" server.py --port "$PORT" ${LAN:+--lan} ${ARGS[@]+"${ARGS[@]}"} & child=$!; wait $child; echo "Server stopped, restarting"; sleep 2; done ) &
  KEEPER=$!
  trap 'kill $KEEPER 2>/dev/null; wait $KEEPER 2>/dev/null' EXIT
  trap 'exit 130' INT TERM
  for _ in $(seq 20); do healthy && break; sleep .5; done
  healthy || { echo "The server did not start. Is port $PORT taken?"; exit 1; }
fi

if [ -n "$LAN" ]; then
  "$PY" qr.py "$PORT"
  grep -qs '^ENABLED=yes' /etc/ufw/ufw.conf && printf '  If phones cannot connect, the firewall blocks them. This allows it:\n      sudo ufw allow proto tcp from 192.168.0.0/16 to any port %s\n' "$PORT"
fi
if [ -z "$FULL" ]; then
  printf '\n  New Year dashboard is running. Open this link (Ctrl+click):\n\n      %s\n\n  F in the page switches full screen on and off.\n' "$URL"
  [ -n "${KEEPER:-}" ] || exit 0          # another terminal runs the server
  printf '  Keep this terminal open. Ctrl+C stops the dashboard.\n\n'
  # Stops the laptop from falling asleep as long as this runs. No system setting is changed.
  if command -v systemd-inhibit >/dev/null && systemd-inhibit --what=idle:sleep true 2>/dev/null; then
    systemd-inhibit --what=idle:sleep --who="New Year dashboard" --why="Countdown running" sleep infinity & AWAKE=$!
    trap 'kill $AWAKE $KEEPER 2>/dev/null; wait $KEEPER 2>/dev/null' EXIT
  fi
  wait "$KEEPER"; exit
fi

if [ -z "${BROWSER_CMD:-}" ]; then
  for b in chromium chromium-browser google-chrome brave-browser firefox; do
    command -v "$b" >/dev/null && { BROWSER_CMD=$b; break; }
  done
fi
case "$(basename "${BROWSER_CMD:-none}")" in
  none) echo "No browser found. Open $URL yourself and press F."; wait; exit ;;
  firefox*)
    cat > "$PROFILE/user.js" <<'JS'
user_pref("browser.aboutwelcome.enabled", false);
user_pref("media.autoplay.default", 0);
user_pref("browser.shell.checkDefaultBrowser", false);
user_pref("browser.sessionstore.resume_from_crash", false);
user_pref("datareporting.policy.dataSubmissionPolicyBypassNotification", true);
JS
    run=("$BROWSER_CMD" --new-instance --profile "$PROFILE" --kiosk "$URL") ;;
  chrom*|google-chrome*|brave*)
    run=("$BROWSER_CMD" --user-data-dir="$PROFILE" --no-first-run --no-default-browser-check
         --disable-session-crashed-bubble ${GPU_FLAGS---ignore-gpu-blocklist} --autoplay-policy=no-user-gesture-required --kiosk "--app=$URL") ;;
  *) run=("$BROWSER_CMD" "$URL") ;;
esac
# Stops the laptop from falling asleep while the dashboard is open. No system setting is changed.
command -v systemd-inhibit >/dev/null && systemd-inhibit --what=idle:sleep true 2>/dev/null \
  && run=(systemd-inhibit --what=idle:sleep --who="New Year dashboard" --why="Countdown running" "${run[@]}")

# A browser crash opens it again; closing it normally ends everything.
for _ in $(seq 50); do "${run[@]}" && break; echo "Browser stopped unexpectedly, reopening"; sleep 2; done
