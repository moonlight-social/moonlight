#!/bin/sh
cd "$(dirname "$0")" || exit 1
stop() { echo; echo "$1"; echo "Press Enter to close this window."; read -r _; exit 1; }
command -v node >/dev/null 2>&1 || stop "Moonlight needs Node 26 or later. Install it from https://nodejs.org and open this file again."
node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 26 ? 0 : 1)' || stop "Moonlight needs Node 26 or later, and this computer has $(node -v). Install the newest from https://nodejs.org and open this file again."
if [ ! -d node_modules ]; then
  echo "Setting Moonlight up. This happens once and needs the internet."
  npm ci --ignore-scripts || stop "The set-up did not finish. Check your internet connection and open this file again."
fi
echo "Keep this window open while you use Moonlight. To stop Moonlight, close it."
MOONLIGHT_OPEN=1 node start.mjs || stop "Moonlight stopped."
