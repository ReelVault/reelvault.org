---
title: Install & run
description: Install ReelVault with Docker, an installer for Windows or Linux, or a portable archive.
outline: [2, 3]
---

# Install & run

::: tip In short
Pick one method below, start ReelVault and open **http://localhost:3030**. The setup wizard then creates your administrator account.
:::

## Choose a method

| If you have… | Use |
|---|---|
| A NAS, home server or always-on PC | [Docker](#option-a-docker) |
| A Windows PC | [Windows installer](#option-b-windows-installer) |
| A Linux machine | [Linux installer](#option-c-linux-installer) |
| A computer where you cannot install anything | [Portable archive](#option-d-portable-archive) |
| A development machine | [Run from source](/guide/from-source) |

Not sure? Use Docker on a server, and an installer on a desktop.

::: info What you need
- A computer that stays on, such as a NAS, mini PC or desktop.
- Your media files on a disk that computer can read.
- A browser on any device you want to watch from.

The Docker image includes ffmpeg. The installers set up ffmpeg for you if it is missing. ReelVault needs ffmpeg to stream.
:::

## Option A: Docker

One container runs the server, the web app and ffmpeg, on port 3030.

```bash
mkdir reelvault && cd reelvault
curl -fsSLO https://raw.githubusercontent.com/ReelVault/installer/main/docker-compose.yml
docker compose up -d
```

Your data is stored in the `reelvault-data` volume.

**To scan your media**, make the folder visible to the container. Open `docker-compose.yml`, find the `volumes:` section under `server`, and remove the `#` in front of the media line. Change `/srv/media` to your folder:

```yaml
    volumes:
      - reelvault-data:/data
      - /srv/media:/media:ro    # your media, read-only
```

Restart with `docker compose up -d`. Then add `/media` as a library folder in the web app.

::: details Run the image without Compose
```bash
docker run -d --name reelvault \
  -p 3030:3030 \
  -v reelvault-data:/data \
  ghcr.io/reelvault/server:latest
```
:::

## Option B: Windows installer

Open PowerShell and run:

```powershell
irm https://raw.githubusercontent.com/ReelVault/installer/main/install/install.ps1 | iex
```

This installs ReelVault to `%LOCALAPPDATA%\ReelVault` and adds a **ReelVault** shortcut to the Start Menu. Open the shortcut, or go to http://localhost:3030.

To choose options, download the script first:

```powershell
irm https://raw.githubusercontent.com/ReelVault/installer/main/install/install.ps1 -OutFile install.ps1

.\install.ps1 -Remote        # reachable from other devices on your network
.\install.ps1 -Port 8080     # use another port
.\install.ps1 -Autostart     # start ReelVault when you sign in
```

Prefer a double-click? Download [`install.bat`](https://github.com/ReelVault/installer/blob/main/install/install.bat) and run it. It runs the same installer.

## Option C: Linux installer

```bash
curl -fsSL https://raw.githubusercontent.com/ReelVault/installer/main/install/install.sh | bash
```

This installs ReelVault to `~/.local/share/reelvault`. On systems with systemd, it also registers a user service that starts ReelVault when you log in. Without systemd, start it with `~/.local/share/reelvault/start.sh`.

To choose options, download the script first:

```bash
curl -fsSL -o install.sh https://raw.githubusercontent.com/ReelVault/installer/main/install/install.sh

bash install.sh --remote       # reachable from other devices on your network
bash install.sh --port 8080    # use another port
bash install.sh --upgrade      # update to the latest release
bash install.sh --uninstall    # remove ReelVault and keep your data
```

## Option D: Portable archive

Use this when you cannot run an installer. Nothing is installed on the system.

1. Download a bundle from the [installer releases](https://github.com/ReelVault/installer/releases):
   - Linux: `ReelVault-<server>-web<web>-linux-x64.tar.gz`
   - Windows: `ReelVault-<server>-web<web>-windows-x64.zip`

   Bundles with `-full` in the name include ffmpeg. Without it, install ffmpeg and make sure it is on your `PATH`.
2. Unpack the archive.
3. Start it with `./start.sh` on Linux, or double-click `start.bat` on Windows.
4. Open http://localhost:3030.

Your data is in the `data` folder inside the unpacked archive. To move ReelVault, move the whole folder.

## Connect other devices

By default, ReelVault only accepts connections from the computer it runs on. To use it from a phone or another computer:

- **Installers**: add `--remote` (Linux) or `-Remote` (Windows).
- **Docker**: nothing to change. The container already listens on all network interfaces.
- **Portable archive**: set `APP_HOST=0.0.0.0` in `settings.env` (Linux) or `settings.cmd` (Windows), then restart.

On the other device, open `http://<address-of-your-computer>:3030`. For access from outside your home, read [Remote access](/guide/remote-access) first.

## Next steps

- [First-run setup](/guide/first-run): create the administrator and your first profile.
- [Adding your media](/guide/libraries): point ReelVault at your folders.
- [What is new in 1.3](/guide/whats-new): if you are upgrading from 1.2.
