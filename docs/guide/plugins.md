---
title: Installing plugins
description: Install, update, pin and hide plugins from the admin panel. Includes the official plugins.
outline: [2, 3]
---

# Installing plugins

::: tip In short
Plugins add features to ReelVault, such as metadata providers, notifications and media requests. Install them in **Admin → Plugins**. You can turn one off without uninstalling it.
:::

## Install a plugin

**From the catalog** (recommended):

1. Open **Admin → Plugins** and go to the catalog.
2. Open a plugin. Read its description, changelog, versions and the capabilities it requests.
3. Press **Install**.

**From a file:** in the install dialog, choose the plugin archive. ReelVault checks it first. If it is broken, the archive is listed with the reasons, and nothing is installed.

::: warning Install only plugins you trust
A plugin runs on your server. Each plugin lists what it can access on its page. Check that before you install.
:::

## Official plugins

| Plugin | What it does |
|---|---|
| **TMDB Metadata Provider** | Posters, descriptions and ratings from The Movie Database |
| **OMDb Metadata Provider** | Metadata from OMDb, with IMDb data |
| **Collection Gaps** | Shows collections in your library that are missing titles |
| **Community Markers** | Shared skip markers for intros, credits and recaps, with voting |
| **Trailers** | Search and play YouTube trailers for movies and series |
| **Cinemamode** | Plays random trailers of similar titles before a movie |
| **Media Requests** | Users request missing titles, admins approve, and users are told when the title arrives |
| **Bug Reports** | Lets users report playback and metadata problems, with an admin panel |
| **Webhooks** | Sends server events, such as new media or playback start and stop, to Discord, Telegram or any JSON endpoint |
| **Notify Webhook** | Sends each in-app notification to a JSON webhook |

## Keep plugins up to date

- An **Update available** badge appears when the catalog has a newer version.
- **Pin** a plugin to keep its current version, so updates do not replace it.
- If a new version does not start, ReelVault restores the previous version and its settings, and reports that it did so.

## Choose what a plugin shows

Open a plugin's settings and find the **Interface** card. It lists every page, dialog, tab, button, search result and pre-playback item the plugin adds. Turn off any of them with its switch. The plugin keeps running.

Use the master switch to hide the whole interface at once. **Show everything again** brings it all back.

## Plugin settings

Each plugin has its own settings page. Secret values, such as API keys, are saved on your server and never shown again. A **Set** badge shows that a value is saved.

## Outside connections

A plugin may contact services outside your server, such as TMDB or a webhook URL. Only the domains listed in the `plugins.http.allowedDomains` setting are reachable from plugins. Add a domain there only when a plugin needs it.

## Uninstall a plugin

Uninstalling keeps a backup of the plugin's settings. Install the same plugin again, and the settings come back.

## Next steps

- [Artwork & descriptions](/guide/metadata): set up TMDB or OMDb.
- [Plugins for developers](/plugins/getting-started): build your own.
