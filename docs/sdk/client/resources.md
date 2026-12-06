---
title: Resources & realtime
description: Every resource client on ReelVaultClient, plus realtime WebSocket events and playback commands.
outline: [2, 3]
---

# Resources & realtime

A `ReelVaultClient` instance exposes 25 resource clients. Method parameters and return types are all inferred from the shared contracts (`@reelvault/sdk/common`), so treat this page as a map — your editor has the details.

Collection endpoints share conventions: `getAll` supports pagination (`limit`, `offset` / `page`), sorting and a `fields` projection (request only the relations you need; empty `fields` loads full relations). Methods typed `getAll<F>` are generic over the projected field set, so the returned row type narrows to what you asked for.

Methods marked **1.3** were added in SDK 1.3.0.

## User & profile

### `api.auth`

Account lifecycle, sessions, two-factor, Quick Connect — full listing in [Authentication](/sdk/client/authentication#session-management-routes). Version 1.3 adds `changePassword({ currentPassword, newPassword })` **1.3** and `getBackupCodesStatus()` **1.3**, which returns `{ remaining }`.

### `api.setup`

| Method | Purpose |
|---|---|
| `getStatus()` | First-run setup state |
| `createAdmin(body)` | Create the first administrator (needs `x-setup-token`) |

### `api.profiles`

Playback profiles (who is watching): `getAll`, `create`, `getById`, `update`, `delete`, `switch`, `getPreferences`, `updatePreferences`, `getPreferenceDefaults`, `resetPreferences`, `uploadAvatar`, `getPinStatus(id)` **1.3** (returns `{ hasPin }`, never the PIN).

### `api.me`

Everything scoped to the current viewer:

- progress & resume: `getContinueWatching`, `dismissContinueWatching(metadataId)` **1.3**, `getPlaybackProgress`, `updatePlaybackProgress`, `resetPlaybackProgress(mediaFileId, { scope })` (`scope` is `file` or `title`) **1.3**, `setWatchStateBulk({ mediaFileIds, watched })` **1.3** (up to 500 files)
- stream preferences: `getStreamPrefs`
- suggestions: `getPlaybackSuggestions`, `getPlaybackSuggestionsBatch(metadataIds)` (≤50 ids, returns each item's suggestion + watchlist flag)
- watchlist: `getWatchlist` (pass `hydrate: true` to embed each item's full metadata card in one call), `isInWatchlist`, `addToWatchlist`, `removeFromWatchlist`, `toggleWatchlist`, `getWatchlistStatuses`, `bulkUpdateWatchlist({ add, remove })` **1.3** (up to 500 titles per list), `clearWatchlist()` **1.3**
- history & stats: `getWatchedHistory`, `syncWatchedHistory`, `isWatched`, `getInsights`, `getWrapped`, `clearWatchedHistory`
- ratings: `getRatings`, `rate`, `deleteRating`

### `api.notifications`

`getAll`, `getPage({ page, limit, unreadOnly, type })` **1.3**, `getUnreadCount`, `markRead`, `markAllRead(type?)` (the `type` filter is new in **1.3**), `delete(id)` **1.3**, `deleteMany(ids)` **1.3** (up to 200).

## Library & files

### `api.libraries`

`getAll`, `create`, `getById`, `update`, `delete`, `scan`, `scanPath`, `getIgnoredAssets`.

Library icons **1.6**:

- `uploadLibraryIcon(id, file)` — uploads a PNG, WebP, JPEG or SVG (up to 256 KB) and replaces the previous uploaded icon; returns the stored `icon` value.
- `deleteLibraryIcon(id)` — returns the library to its type's default icon.
- `libraryIconUrl(id, version?)` — absolute URL of the uploaded image. Pass the library's `icon` value as `version`; it is sent as the cache-busting `v` parameter.

`Library.icon` is `"lucide:<icon-name>"`, `"upload:<iso-timestamp>"` or `null`. `create` and `update` take an optional `icon` with the same values.

Scan progress **1.3**:

- `getScanProgress()` — queued and running scans, with `progressPercent` (`null` while a scan is still discovering files)

Files a scan could not ingest are in the review queue (`api.admin`, **1.4**). The 1.3 `getScanFindings`, `setScanFindingIgnored`, `getScanFindingCandidates` and `checkErrors` were removed in 1.4.

### `api.media` (media files)

- retrieval: `getAll`, `getById`
- artifacts & markers: `getArtifacts`, `getArtifact`, `getAllMarkers` (`type`, `source`, `q`, `page`, `limit` **1.3**), `getMarkers`, `setMarkers`, `deleteMarkers`, `importMarkers(ndjson)` **1.3**
- maintenance: `refresh`, `refreshAll`, `scan`, `update`, `reassign`, `delete`

The match audit moved to the review queue in 1.4 (`api.admin.runCurationAudit`); `getAudit` and `getAuditStatus` were removed.

## Metadata & catalog entities

### `api.metadata` (titles)

`getAll`, `getById`, `getDetailsView` (one request for the full details page), `update`, `rematch` (`overwriteLocked` **1.3**), `linkProvider`, `getImageOptions`, `selectImage`, `uploadImage`, `refreshImages`, `merge`, `delete`, `getSimilar`, `searchGlobal` (fuzzy fallback search), `getStatuses()` **1.3** (distinct catalog statuses, such as *Ended*).

### Entities

| Client | Methods |
|---|---|
| `api.collections` | `getAll`, `getById`, `update`, `updateOrder` |
| `api.seasons` | `getAll`, `getById` |
| `api.episodes` | `getAll`, `getById`, `refresh`, `refreshImage` |
| `api.people` | `getAll`, `getById`, `refresh`, `refreshImage` |
| `api.genres` / `api.keywords` / `api.companies` | `getAll`, `getById` (`companies` adds `getMetadata`) |
| `api.images` | `getById`, `getUrlById`, `delete` |

### `api.discover`

`getDiscoverView` — curated feeds (trending, popular, …) aggregated from enabled metadata providers.

## Playback

### `api.playbackSessions`

The heart of streaming. A session pins a transcode/remux pipeline to one media file for one viewer:

| Method | Purpose |
|---|---|
| `create(body)` | Open a session (server decides direct play / remux / transcode from client capabilities) |
| `getPlaylistUrl(session)` / `getSegmentUrl(...)` | Direct media URLs for the player (hls.js) |
| `sendCommand(sessionId, command)` | Remote control — see [commands](#playback-commands) |
| `seek(sessionId, position)` | Seek with server-side stream-start alignment |
| `getTranscodeProgress(sessionId)` | Transcoded ranges for the progress bar |
| `getDiagnostics(sessionId)` | Pipeline diagnostics |
| `keepAlive(sessionId)` | Heartbeat — keeps the session alive |
| `release(sessionId)` | Close the session and stop transcode workers |
| `listMine()` / `getView(sessionId)` | Session introspection |

### `api.subtitles`

Library subtitles: `getAll` (with `q` for a text search **1.3**), `getById`, `create`, `update`, `delete`, `getContent`; provider-backed search & download: `listProviders`, `searchProviders`, `downloadFromProvider`.

### `api.downloads`

Offline copies with server-side quota/retention: `list`, `prepare`, `getStatus`, `getFileUrl`, `remove`, `retry(jobId)` **1.3** (queues a failed or cancelled download again), `cancel(jobId)` **1.3**.

## Platform

### `api.providers`

`list` (installed metadata/subtitle providers), `getConfigurations`, `search` (titles across providers — used by identify/requests flows).

### `api.plugins`

`list`, `getUiManifest` (aggregated `ui.json` manifest), `call` (invoke a plugin route — the same path the website's plugin host uses).

### `api.admin`

The admin surface is large; grouped highlights:

- system: `getSystemSettings`, `updateSystemSettings`, `resetSystemSettings`, `exportSystemSettings()` **1.3**, `importSystemSettings(body)` **1.3**, `getAnalytics`, `getStats`, `getCacheStats`, `getLiveActivity`
- workers & jobs: `getWorkers`, `runWorker`, `runWorkerCategory`, `cancelWorker`, `cancelAllWorkers`, `resumeWorkerOperation`, `updateWorkerTriggers`, `purgeWorkerHistory`, `cancelWorkerJob`, `getWorkerOperations`, `cancelWorkerOperation`, `cancelAllWorkerOperations`; **1.3**: `setWorkerScheduleEnabled(workerId, enabled)`, `retryWorkerJob(jobId)`, `getWorkerWatchdog()`, `getWorkerJobs({ page, limit, workerId, status })`
- users: `getUsers` (`role`, `status` filters **1.3**), `getUser`, `getUserFull`, `createUser`, `updateUser`, `setUserPassword`, `deleteUser`, profile & preference management
- metadata providers: `getMetadataProviderConfigurations`, `updateMetadataProviderConfiguration`, `reorderMetadataProviderConfigurations`
- ffmpeg: `getFfmpegCapabilities`, `refreshFfmpegCapabilities`
- plugins & catalog: `getPlugins`, `enablePlugin`, `disablePlugin`, `reloadPlugin`, `reloadPlugins`, `getPluginRepositories`, `createPluginRepository`, `updatePluginRepository`, `deletePluginRepository`, `refreshPluginRepository`, `getPluginCatalog`, `installCatalogPlugin`, `installPluginArchive`, `uninstallPlugin`
- media hygiene: `refreshMetadata`, `deleteOrphanMetadata`, `generateAllTrickplay`, `getTrickplayStats`
- infrastructure: `getProcesses`, `getResources`, `getLogFiles`, `getLogs`, `getAudit`, `deleteLogFile`, `cleanupLogs`, `browseFilesystem`, `getDatabaseBackups`, `createDatabaseBackup`, `deleteDatabaseBackup`, `getRemoteAccessDiagnostics`
- downloads: `getDownloadJobs`, `deleteDownloadJob`

`installCatalogPlugin` accepts an optional `version` to install — or roll back to — a specific release from the catalog's version history.

Added in **1.3**:

- updates: `getUpdateHistory({ page, limit })`, `cancelUpdate(target)`, `installUpdate(target, { force })`, `rollbackUpdate(target, { force })`
- plugins: `setPluginsEnabled({ enabled, pluginIds })`, `setPluginPinned(id, pinned)`, `setPluginCsp(id, enabled)`, `resetPluginConfig(id, { keys? })`, `exportPluginConfig(id)`, `importPluginConfig(id, file)`, `getPluginUiSettings`, `updatePluginUiSettings`, `resetPluginUiSettings`
- database: `getDatabaseMigrations()`, `getDatabaseIntegrity()`, `optimizeDatabase()`, `restoreDatabase(fileName, { force? })`
- logs, audit and resources: `getAudit({ q })`, `getAuditOptions()`, `getAuditSummary(query)`, `getResources({ hours })`, `getLiveSessionLogUrl(sessionId)`
- trickplay: `regenerateTrickplay({ scope, id, force? })` (`scope`: `library`, `title`, `season`, or `titles` with `ids`), `getTrickplayRegenerationReport(operationId)`, `getArtifactStats()`, `deleteTrickplay(mediaFileId)`, `deleteTrickplayMany(mediaFileIds)`
- streams and keys: `terminateLiveStreams({ sessionIds, reason })`, `rotateApiKey(id)`, `updateApiKey(id, { name, expiresAtDays })`

Review queue **1.4** — one list of files that need a look. Each finding has a `source`: `scan` (a scan could not ingest it), `audit` (its metadata match looks wrong, details in `suspect`) or `decode` (FFmpeg reported decode errors, in `decodeErrors`):

- `getCurationFindings({ libraryId, status, source, reason, q, blocked, page, limit })` — server-paged findings
- `ignoreCurationFindings({ libraryId, source, filePaths, ignored })` — ignore or restore up to 50 findings of one source; later runs keep them ignored
- `getCurationCandidates({ libraryId, filePath })` — searches the providers for the title in a scan finding's file name, only when you call it
- `matchCurationFindings(body)`, `importCurationFinding(body)`, `blockCurationPaths(body)` — act on scan findings
- `runCurationAudit()` — queues the metadata match audit over the whole catalog
- `runCurationDecodeCheck({ libraryIds })` — queues an FFmpeg decode check over the libraries

Both runs return an `operationId` and write their results into the queue; a file that is fine again leaves it.

### `api.health`

`check` — the full subsystem report. **1.3:** `live()` answers while the process runs, and `ready()` answers only while the database responds. Use them for container health checks.

## Realtime

The client does **not** own a WebSocket; it builds the URL and hands you the event contract.

```ts
const wsUrl = api.events.getWebSocketUrl({ profileId }); // http(s)→ws(s), path /v1/events/ws
const socket = new WebSocket(wsUrl);
```

Messages are `RealtimeEventMessage` envelopes:

```ts
interface RealtimeEventMessage<TData = unknown> {
  type: string;     // key of RealtimeEventMap, e.g. "playback:session:progress"
  payload: TData;
  occurredAt: string;
}
```

`RealtimeEventMap` (from `@reelvault/sdk/common`) types the known payloads:

| Event | Payload highlights |
|---|---|
| `notification:created` | notification fields (`id`, `title`, `type`, `data`, …) |
| `library:scan:completed` | `libraryId`, `libraryTitle` |
| `worker:job:completed` | `jobId`, `workerId`, `type` |
| `worker:progress` | `jobId`, `operationId?`, `workerId`, `percent` — at most one frame per second per running job |
| `playback:session:started` / `ended` / `terminated` | `sessionId`, `mediaFileId`, `reason?` |
| `playback:session:seeked` | `sessionId`, `startTime` (real stream start), `position?` |
| `playback:session:progress` | `sessionId`, `position?`, `duration?`, `isPaused?` |
| `playback:progress:updated` | `mediaFileId`, `position`, `duration`, `completed` |
| `playback:command` | `sessionId`, `command` (remote control arriving at this client) |
| `auth:session:revoked` | `sessionId` — sign the user out |
| `settings:changed` **1.3** | `keys`, `actorUserId`, `updatedAt` — sent to administrator sessions when settings are saved |
| `system.resource_alert` / `system.rescue_state` | server health telemetry |

Note the two namespaces: client realtime events are **colon-separated** (`playback:*`), while plugin events (inside the server) are dot-separated (`media.file.ready`) — see [Jobs, events & hooks](/plugins/jobs-and-events).

### Playback commands

Remote-control commands go over HTTP and are delivered to the target session's socket by the server:

```ts
await api.playbackSessions.sendCommand(sessionId, { type: "seek", relative: -10 });
await api.playbackSessions.sendCommand(sessionId, { type: "pause" });
```

`PlaybackCommand`: `{ type: "play" | "pause" | "seek" | "stop" | "setVolume", position?, relative?, volume? }` (`relative` is a signed offset in seconds; `volume` is 0–1). The response `{ delivered, command }` tells you whether the session was connected.
