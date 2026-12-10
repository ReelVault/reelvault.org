---
layout: home
title: ReelVault Documentation
description: ReelVault is a self-hosted media server. Install it, use it and extend it.

hero:
  name: "ReelVault"
  text: "Your media, on your hardware"
  tagline: Build a library from your movies and shows, watch them on any screen at home, and add features with plugins. Version 1.3.0.
  image:
    src: /screenshots/dashboard.webp
    alt: The ReelVault dashboard
  actions:
    - theme: brand
      text: Install ReelVault
      link: /guide/getting-started
    - theme: alt
      text: What is new in 1.3
      link: /guide/whats-new
    - theme: alt
      text: For developers
      link: /sdk/

features:
  - icon: 🖥️
    title: Install in one command
    details: Use an installer for Windows or Linux, or run the Docker image. The setup wizard creates your administrator account.
    link: /guide/getting-started
    linkText: Install
  - icon: 🎬
    title: Plays what your device supports
    details: Files play untouched whenever your device can handle them. The server converts only when it has to, and uses your graphics card if it can.
    link: /guide/playback
    linkText: Playback
  - icon: 🧩
    title: Plugins from the admin panel
    details: Metadata, subtitles, media requests, webhooks and more. Install and update them without rebuilding anything.
    link: /guide/plugins
    linkText: Plugins
  - icon: 👨‍👩‍👧
    title: One account, many profiles
    details: Each profile keeps its own progress, watchlist and preferences. Protect a profile with a PIN.
    link: /guide/users-and-profiles
    linkText: Profiles
---

## For developers

Build on ReelVault with the typed TypeScript SDK, or write a plugin that runs inside the server.

- [SDK overview](/sdk/): the `@reelvault/sdk` package and its entry points.
- [Write a plugin](/plugins/getting-started): from an empty folder to a published plugin.
- [Reference](/reference/): exact signatures for the client, the plugin host and the UI kit.
- [Generated plugin reference](/reference/plugin/generated/capabilities): capability names, operations, events and limits from the SDK contract.
