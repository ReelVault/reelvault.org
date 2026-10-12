---
title: FAQ
description: Quick answers to the questions people ask most often about ReelVault.
outline: [2, 3]
---

# FAQ

## Do I need a powerful computer?

Not for playback of files your devices can play directly. Converting video needs more processing power. A supported graphics card does much of that work. See [Transcoding & hardware](/guide/transcoding).

## Do I need to install ffmpeg?

No, not with the Docker image or the installers. The installers set it up when it is missing. The portable archive with `-full` in its name includes it. Other archives need ffmpeg on your `PATH`.

## Where is my data stored?

In the data folder of your install: the `reelvault-data` volume for Docker, or the `data` folder for installers and the portable archive. See [Backups & upgrades](/guide/maintenance#what-to-back-up).

## Does ReelVault change my media files?

No, by default. Metadata is kept in ReelVault's database. Only a library that uses a sidecar format writes metadata files next to your media. See [Adding your media](/guide/libraries#advanced-write-metadata-next-to-your-files).

## Do I need internet access?

Playing your own files works without it. Posters, descriptions and ratings come from metadata plugins, which need internet access. Plugins you install may contact other online services too.

## Can I watch from outside my home?

Yes. The safest way is a VPN, such as Tailscale. You can also publish ReelVault with HTTPS. See [Remote access & HTTPS](/guide/remote-access).

## Can several people watch at the same time?

Yes. Each stream uses a slot, and the server limits how many run at once. Admins can change the limits. See [Transcoding & hardware](/guide/transcoding#stream-limits).

## Can people create their own accounts?

Not by default. An admin can allow it in **Settings → System**. See [Users & profiles](/guide/users-and-profiles#who-can-create-accounts).

## Which metadata provider should I use?

**TMDB** is the usual choice, with a free API key. **OMDb** is a good second source for IMDb data. You can use both. See [Artwork & descriptions](/guide/metadata).

## Is there a mobile app?

A native mobile app is in development and not released yet. On a phone, open ReelVault in the browser and add it to your home screen. See [Web app](/guide/website).

## How do I update ReelVault?

From **Admin → Updates** for installs. For Docker, pull the new image and restart the container. See [Backups & upgrades](/guide/maintenance#update-reelvault).

## I forgot the administrator password. What now?

Use the offline reset on the server. See [Users & profiles](/guide/users-and-profiles#lost-password).

## What license is ReelVault under?

ReelVault is free software released under the GNU General Public License, version 3 (GPL-3.0).

## Where do I report a bug?

In the [ReelVault GitHub organization](https://github.com/ReelVault). Include the log zip from **Admin → Logs**. See [Diagnostics & logs](/guide/diagnostics).
