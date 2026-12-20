# Deploying maaks.me

A push to `master` builds a new image on GitHub. The server checks for one every 2 minutes and
starts it. If the new version doesn't answer within 30 seconds, the old one keeps running.

## Set up the server once

1. On GitHub, open the `personal-blog` package under **Packages**, then **Package settings**, and
   change its visibility to **Public**. The image contains no stories or photos.
2. Copy this folder to the server and run the installer there:

   ```sh
   scp -r deploy user@server:
   ssh -t user@server 'cd deploy && sudo sh install.sh'
   ```

It starts the site at once, as the container `maaks-web` on port 3001, with `~/maaks-content`
mounted read-only. Stories and photos are published separately with `npm run publish-stories`.

## Day to day

- What happened: `journalctl -u maaks-web-update -n 30`
- Pause updates: `sudo systemctl stop maaks-web-update.timer`, and `start` to resume
- A version that failed is skipped. Push a fix to try again.
