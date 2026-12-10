---
title: Manifest & capabilities
description: plugin.json — identity, capabilities and the manifest v2 contract.
outline: [2, 3]
---

# Manifest & capabilities

The manifest (`plugin.json`) is read **before** your module is imported — it is the contract that decides whether your code runs at all.

Point `entry` at the TypeScript source; `bun run build-catalog` bundles it and rewrites the path to the emitted `.js` file in the package.

## v1 and v2

- **v1** (the default when `apiVersion` is omitted or `1`) is the original contract: `id`, `name`, `version`, `entry` and `capabilities`. The capabilities are shown to the administrator at install time and auto-granted; every `host.*` call still checks them at runtime.
- **v2** (`apiVersion: 2`) adds a permission model and declarative metadata. It requires a `permissions` entry with a `reason` for **every** capability you declare; the manifest validator rejects a v2 manifest whose permissions do not cover its capabilities or whose reasons are empty. Grant enforcement is implemented separately from this validation.

v2 is supported by the 1.4.0 SDK and newer servers. Use `minServerVersion` when your code needs a newer host API; older servers refuse to install it (`plugin.server_too_old`).

A minimal v1 manifest:

```json
{
	"id": "org.example.hello",
	"name": "Hello",
	"version": "1.0.0",
	"description": "Says hello.",
	"homepage": "https://github.com/you/hello-plugin",
	"license": "GPL-3.0",
	"entry": "./index.ts",
	"capabilities": ["jobs", "httpRoute", "mediaRead"]
}
```

The same plugin as a v2 manifest (start from [`plugin-template`](https://github.com/ReelVault/plugin-template) and add the v2 fields):

```json
{
	"apiVersion": 2,
	"id": "org.example.hello",
	"name": "Hello",
	"version": "1.0.0",
	"description": "Says hello.",
	"entry": "./index.ts",
	"capabilities": ["jobs", "httpRoute", "mediaRead"],
	"permissions": [
		{ "name": "jobs", "reason": "Schedule refreshes of cached data" },
		{ "name": "httpRoute", "reason": "Serve the plugin's endpoints" },
		{ "name": "mediaRead", "reason": "Read media files to build the cache" }
	],
	"isolation": "in-process",
	"minServerVersion": "1.4.0",
	"hosts": ["api.example.com"],
	"quotas": { "storageBytes": 1048576, "httpRequestsPerMinute": 60 }
}
```

`apiVersion` here is the **plugin manifest** version. Catalogs have their own, unrelated `apiVersion` (`reelvault-catalog.json` currently uses `1`); see [Publishing & catalogs](/plugins/publishing). Do not copy the catalog value into `plugin.json`.

## Core fields

| Field | Meaning |
|---|---|
| `id` | Unique identifier, reverse-domain style (e.g. `org.reelvault.tmdb`). Only `[A-Za-z0-9._-]`. |
| `name` / `version` | Display name and your plugin's semver. |
| `entry` | Module path (relative to the plugin dir) that default-exports the plugin object. |
| `capabilities` | **What the plugin uses from the host.** Verified at runtime — touching an undeclared capability aborts loading immediately. The generated [capabilities](/reference/plugin/generated/capabilities) page lists the current names. |
| `description` / `homepage` / `license` | Metadata for catalogs and the admin UI. |
| `minServerVersion` | Optional semantic version — servers older than this refuse to install the plugin (`plugin.server_too_old`). Use it when the code needs newer host APIs. |

## v2 fields

| Field | Meaning |
|---|---|
| `apiVersion` | `1` or `2`. Omitted means v1. Controls which of the v2 fields are validated; it is not the catalog `apiVersion`. |
| `permissions` | `{ name, reason }[]`, where `name` is a declared capability and `reason` explains it to the administrator. Required for every capability in v2; names must be known capabilities and unique. |
| `isolation` | Isolation mode the plugin is authored for. `in-process` is the default and the only mode supported by 1.4.0; `process` and `wasm` are reserved for later hardening and are rejected today. |
| `csp` | Extra content-only CSP sources for plugin-provided content, e.g. `{ "img-src": ["https://example.org"] }`. Script and style execution cannot be extended; see [Frontend (ui.json)](/plugins/ui). |
| `hosts` | Outbound HTTP hosts the plugin is authored for. Each entry is a plain `http(s)` host (no wildcards, paths, credentials or query); outbound access is still governed by the server's `plugins.http.allowedDomains` setting. |
| `quotas` | Requested per-plugin resource limits: `storageBytes`, `httpRequestsPerMinute`, `cpuMsPerCall`, `memoryBytes`. The validator checks the keys and bounded ranges; omitted values use server defaults. |
| `contributes` | Declarative metadata about the plugin's `operations`, `events`, `providers`, `routes`, `jobs`, `ui` and `services`. The validator checks its shape; registrations still happen in `setup()`. Use [generated operations](/reference/plugin/generated/operations) for operation ids and phases. |
| `dependencies` | `{ id, version, optional? }[]` — plugin ids this plugin depends on. Identifiers and versions are validated; a plugin cannot also appear in `conflictsWith`. |
| `conflictsWith` | Plugin ids that cannot be declared alongside this one. |
| `provides` / `requires` | `{ id, version }[]` service contracts this plugin offers to, or expects from, other plugins. Both are format-validated; service resolution is implemented separately. |
| `checksum` | Integrity digest of the installed package, in the catalog's `sha256-<64 hex chars>` form. Catalog installations verify the archive checksum before extraction. |
| `signature` | Catalog signature over the package checksum, when the catalog signs releases (base64url string). |

## Capabilities

Capabilities are the **only** host access gate: every `host.*` call asserts the matching capability the first time it runs. Declaring the capability in `plugin.json` is therefore mandatory — using an undeclared one aborts loading with an error naming it.

| Capability | Unlocks |
|---|---|
| `metadataProvider` | `host.providers.register` — serve metadata to the server |
| `providerAccess` | `host.providers.list/search/getDetails/…` — consume other plugins' providers |
| `subtitleProvider` | `host.subtitles.register` |
| `mediaAnalyzer` | `host.media.registerAnalyzer` — derive source/edition/quality tags |
| `mediaRead` | `host.media.get/getRevision/listEpisodeFilesBySeason/listAllMediaFiles` |
| `metadataRead` | `host.metadata.get/findByExternalId/findManyByExternalIds` |
| `artifactsRead` | `host.artifacts.list` |
| `artifactsWrite` | `host.artifacts.write/deleteByKind` |
| `ffmpegRun` | `host.ffmpeg.runAnalyse/extractFrame/extractSprite` |
| `markers` | `host.markers` — intro/credits/recap markers |
| `jobs` | `host.jobs` and `host.tasks` — queue work and cron-style tasks |
| `eventHandler` | `host.events.on`, `host.hooks.*`, `host.operations.*`, `host.realtime.*` |
| `storage` | `host.storage` — per-plugin KV + blobs |
| `httpRoute` | `host.routes.register` — expose endpoints under `/v1/plugins/<id>/*` |
| `accessPolicy` | `host.access.register` — veto stream playback, downloads and subtitles |
| `notification` | `host.notifications.create` |
| `notificationChannel` | `host.notificationChannels.register` — deliver notifications to an external channel |
| `httpFetch` | `host.http.fetch` — outbound HTTP |
| `playbackAuthorize` | `host.playback` — authorize/terminate playback sessions |
| `authProvider` | `host.authProviders.register` — external authentication source (requires consent) |
| `searchHooks` | `host.operations` on `search.query` |
| `mediaWrite` | `host.mediaWrite` — move/rename/delete library media |
| `metadataWrite` | `host.metadataWrite` — update titles, ratings, tags and watched state |

The generated [capabilities](/reference/plugin/generated/capabilities) page is the source of truth for the names and for operations that require them. Declare the narrowest set you can get away with.

## In practice

Add the capability to `plugin.json` **before** you call the matching `host.*` API. The abort happens on the first call, and the error names the capability — so declaring upfront is easier than debugging the abort after the fact. In v2, add the matching `permissions` entry with a reason at the same time.

Configuration lives next to your code (see [Configuration](/plugins/config)) and the plugin's UI is described in `ui.json`.
