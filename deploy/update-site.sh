#!/bin/sh
# Starts the newest image of the site if it changed. Run every 2 minutes by maaks-web-update.timer.
# If the new version does not answer, the old one is started again and that image is skipped.
set -eu

IMAGE=${IMAGE:-ghcr.io/refilutub/personal-blog:latest}
NAME=${NAME:-maaks-web}
PORT=${PORT:-3001}
CONTENT_DIR=${CONTENT_DIR:?set CONTENT_DIR to the folder with the stories and photos}
STATE_DIR=${STATE_DIR:-/var/lib/maaks-web}

if ! docker pull -q "$IMAGE" >/dev/null; then
    echo "Could not download $IMAGE. If the package is private, make it public on GitHub." >&2
    exit 1
fi
new=$(docker image inspect -f '{{.Id}}' "$IMAGE")
current=$(docker inspect -f '{{.Image}}' "$NAME" 2>/dev/null || true)
[ "$new" = "$current" ] && exit 0
if [ "$new" = "$(cat "$STATE_DIR/failed" 2>/dev/null || true)" ]; then exit 0; fi

start() {
    docker run -d --name "$NAME" -p "$PORT:3000" -v "$CONTENT_DIR:/data/content:ro" --restart always "$1" >/dev/null
}
answers() {
    for _ in $(seq 30); do
        curl -fs -o /dev/null "http://localhost:$PORT/been" && return 0
        sleep 1
    done
    return 1
}

echo "Starting the new version $(echo "$new" | cut -c8-19)"
docker rm -f "$NAME" >/dev/null 2>&1 || true
start "$new"
if answers; then
    echo "The new version is running"
    # Keep the disk from filling up with old versions.
    [ -n "$current" ] && docker rmi "$current" >/dev/null 2>&1 || true
    exit 0
fi

echo "The new version did not answer, so the old one is started again. Its last log lines:" >&2
docker logs --tail 30 "$NAME" >&2 || true
mkdir -p "$STATE_DIR"
echo "$new" > "$STATE_DIR/failed"
docker rm -f "$NAME" >/dev/null
[ -n "$current" ] && start "$current"
exit 1
