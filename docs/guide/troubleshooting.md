---
title: Troubleshooting
description: Common problems, their likely causes and how to fix them.
outline: [2, 3]
---

# Troubleshooting

::: tip In short
Find your symptom below. Most problems come from the port, a missing folder, the network or a missing metadata plugin.
:::

## The page does not open at localhost:3030

Check that ReelVault is running:

| Install | Check |
|---|---|
| Docker | `docker compose ps` should show the server as running. Read the errors with `docker compose logs -f` |
| Linux installer | `systemctl --user status reelvault`. Read the log with `journalctl --user -u reelvault` |
| Windows installer | Open **ReelVault** from the Start Menu. Its window shows errors |
| Portable archive | The `start.sh` or `start.bat` window must stay open |

If another program uses the port, choose another one:

- Linux installer: `bash install.sh --port 8080`
- Windows installer: `.\install.ps1 -Port 8080`
- Docker: change the port mapping in `docker-compose.yml` to `"8080:3030"`
- Portable archive: set `APP_PORT=8080` in `settings.env` (Linux) or `settings.cmd` (Windows)

Then open `http://localhost:8080`.

## Other devices cannot connect

- Use your computer's address on your network, such as `http://192.168.1.20:3030`. `localhost` only works on the computer itself.
- Make sure ReelVault listens on the network. See [Install & run](/guide/getting-started#connect-other-devices).
- Allow the port through the computer's firewall.

## The setup wizard asks for a setup token

The server was started with `SETUP_TOKEN_ENABLED=true`. Find the token in the server log, where it is written once at startup:

```bash
docker compose logs server | grep -i "setup token"
```

If you cannot find it, set your own token instead, at least 16 characters long, and enter it in the wizard:

```bash
SETUP_TOKEN=a-long-token-you-choose
```

See [First-run setup](/guide/first-run#1-create-the-administrator).

## Libraries show no posters or descriptions

- No metadata plugin is installed. Install **TMDB Metadata Provider** or **OMDb Metadata Provider**. See [Artwork & descriptions](/guide/metadata).
- The API key is missing or wrong. Open the plugin's settings and check it.
- The files are under **Needs attention**. Rename them. See [Naming your media](/guide/naming-your-media).

## A scan finds nothing

- The folder is not in the library, or ReelVault cannot read it. Check the source folder, and that the drive is connected.
- The files are in a folder ReelVault ignores, such as a hidden folder, or they are named `sample`. See [Naming your media](/guide/naming-your-media#files-that-are-skipped).

## A title matches the wrong film or show

Open the file's page and press **Re-identify**. Pick the right title. Give the file a year or an ID tag to prevent the mistake next time. See [Artwork & descriptions](/guide/metadata#fix-a-wrong-match).

## A stream stops or buffers

1. Lower the **maximum stream bitrate** in **Settings → Playback**. Try 4 Mb/s.
2. Check your network connection between the server and the device.
3. If the log says *max muxing queue size exceeded*, raise `stream.hlsMaxMuxingQueueSize`. See [Transcoding](/guide/transcoding#stream-limits).
4. Download the stream's log from the live activity panel, and include it in your report. See [Diagnostics & logs](/guide/diagnostics#playback-sessions).

## Subtitles do not appear

- The subtitle file has a different name from the video. It needs the same base name, plus a language code. See [Naming your media](/guide/naming-your-media#subtitles).
- The subtitles are picture-based, such as PGS or VobSub. These are not shown as text.
- Add a fallback language in **Settings → Playback**.

## An update is refused

- Streams are playing. Wait until they stop, or confirm the restart when ReelVault asks. See [Backups & upgrades](/guide/maintenance).
- There is not enough disk space. An update needs about five times the archive's size free.
- You use Docker. Pull the new image and restart the container instead.

## I forgot my password

Reset it from the server, with the offline command. See [Users & profiles](/guide/users-and-profiles#lost-password).

## Two-factor codes are rejected

- Check that your phone's clock is correct. Codes depend on the time.
- Use a backup code instead, then turn 2FA on again in **Settings**.

## A plugin stopped working after an update

ReelVault restores the previous version when a new one does not start, and reports that it did. If the plugin still fails, open it under **Admin → Plugins** and read the error code. Pin the plugin to the version you had, until the author fixes the problem.

## Still stuck?

Download the logs with **Download all** on the logs page. Then open an issue in the [ReelVault GitHub organization](https://github.com/ReelVault) and describe what you did, what you expected and what happened. Attach the log zip.
