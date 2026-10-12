---
title: What is ReelVault?
description: ReelVault is a self-hosted media server. Learn what it does, who it is for and how its parts fit together.
outline: [2, 3]
---

# What is ReelVault?

::: tip In short
ReelVault turns the movies and shows on your disks into a library you can watch on any screen at home. It runs on your own hardware.
:::

ReelVault is a **self-hosted media server**. You run it on a computer you own, such as a NAS, a mini PC or a desktop. Then you watch your library in a browser or, soon, a mobile app.

## What you get

- **A library from your own files.** Point ReelVault at your folders. It finds titles, adds posters and descriptions, and keeps your place in each one.
- **Smart playback.** Files play as they are when your device can handle them. The server converts only when it must.
- **Profiles for everyone.** One account, several viewers, each with their own progress and watchlist.
- **Plugins.** Add metadata providers, notifications and more, from the admin panel.
- **An SDK.** Build your own app or plugin on the same API.

## What you need

- A computer that stays on, with enough disk space for your media.
- Your media files, on a disk that computer can read.
- A browser on the devices you want to watch on.

## The parts

| Part | What it is | Status |
|---|---|---|
| **Server** | Scans your files, streams them and serves the API | Released |
| **Web app** | The interface you use in a browser | Released |
| **Mobile app** | A native app for phones and tablets | In development |
| **Plugins** | Add-ons, such as TMDB for metadata and Webhooks for notifications | Released |
| **SDK** | `@reelvault/sdk`, a typed TypeScript client for the API | Released |

## Your data stays with you

Your files and your watch history are stored on your server. Plugins you install may contact other online services, such as TMDB for artwork. You decide which plugins to install.

## Where to next

- [Install ReelVault](/guide/getting-started): choose Docker, an installer or a portable archive.
- [What is new in 1.3](/guide/whats-new): the changes since version 1.2.
- [For developers](/sdk/): the SDK and plugin guides.
