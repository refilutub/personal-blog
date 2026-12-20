#!/bin/sh
# Sets up automatic updates on the server. Run once from this folder: sudo sh install.sh
set -eu

[ "$(id -u)" = 0 ] || { echo "Run it with sudo: sudo sh install.sh" >&2; exit 1; }
for tool in docker curl systemctl; do
    command -v "$tool" >/dev/null || { echo "$tool is missing on this server" >&2; exit 1; }
done
OWNER=${SUDO_USER:-root}
CONTENT_DIR=${CONTENT_DIR:-$(getent passwd "$OWNER" | cut -d: -f6)/maaks-content}
[ -d "$CONTENT_DIR/places" ] || echo "Note: $CONTENT_DIR/places does not exist yet, so the map stays empty until you run npm run publish-stories."

install -m 755 "$(dirname "$0")/update-site.sh" /usr/local/bin/maaks-web-update
cat > /etc/systemd/system/maaks-web-update.service <<UNIT
[Unit]
Description=Start the newest version of maaks.me
After=docker.service network-online.target
Wants=network-online.target

[Service]
Type=oneshot
Environment=CONTENT_DIR=$CONTENT_DIR
ExecStart=/usr/local/bin/maaks-web-update
UNIT
cat > /etc/systemd/system/maaks-web-update.timer <<UNIT
[Unit]
Description=Check for a new version of maaks.me every 2 minutes

[Timer]
OnBootSec=1min
OnUnitActiveSec=2min

[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
systemctl enable --now maaks-web-update.timer

echo "Checking for a new version now…"
if systemctl start maaks-web-update.service; then
    echo "Done. The site runs on port 3001 and updates itself after every push to master."
else
    echo "The first update failed. See why with: journalctl -u maaks-web-update -n 30" >&2
    exit 1
fi
echo "To see what it did later: journalctl -u maaks-web-update -n 30"
