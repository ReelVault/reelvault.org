---
title: Plugin events & hooks
description: The full event map with payloads, the envelope every handler receives, and the hook contracts.
outline: [2, 3]
---

# Plugin events & hooks

## Envelope

Every handler receives a frozen envelope merged with the event-specific payload:

```ts
interface PluginEventEnvelope {
  eventId: string;
  payloadVersion: 1;
  occurredAt: string;   // ISO 8601
  correlationId: string;
}
```

`host.events.on` requires the `eventHandler` capability. Events are notifications **after** the fact; to change a pipeline's input or result, use [`host.operations`](/plugins/operations) with the ids and phases in [Generated operations](/reference/plugin/generated/operations). `host.hooks.*` remains as a compatibility alias for the older import hooks:

```ts
host.events.on("media.file.ready", ({ libraryId, mediaFileId, metadataId }) => { /* … */ });
```

## Event map

`PluginEventDataMap` — payload shapes live in `@reelvault/sdk/plugin`. The authoritative event names are generated from the SDK contract in [Generated events](/reference/plugin/generated/events).

> Server note: `media.file.identified` is emitted when an ingest matches a new media file to metadata (`status: "matched"`), and `media.file.unavailable` when a scan removes files that disappeared from disk. The remaining contract events are all live.

### Plugin

| Event | Payload |
|---|---|
| `plugin.enabled` | `pluginId` |
| `plugin.disabled` | `pluginId` |

### Library

| Event | Payload |
|---|---|
| `library.scan.started` | `libraryId`, `scanId` |
| `library.scan.completed` | `libraryId`, `scanId`, `errors` |
| `library.created` **1.6** | `libraryId` |
| `library.deleted` **1.6** | `libraryId` |

`library.created` and `library.deleted` fire after the change is stored.

### Media files

| Event | Payload |
|---|---|
| `media.file.discovered` | `libraryId`, `mediaFileId` |
| `media.file.ready` | `libraryId`, `mediaFileId`, `metadataId` |
| `media.file.unavailable` | `libraryId`, `mediaFileId` |
| `media.file.identified` | `mediaFileId`, `metadataId`, `status: "matched" \| "unmatched" \| "ignored"` |
| `media.file.technical-data-updated` | `mediaFileId`, `size`, `sourceMtimeMs`, `audioChanged` |
| `media.file.reassigned` **1.6** | `mediaFileId`, `fromMetadataId: string \| null`, `toMetadataId` |
| `media.file.deleted` **1.6** | `mediaFileId` |

### Metadata

| Event | Payload |
|---|---|
| `metadata.search.requested` | `type: "movie" \| "tv_show"`, `title`, `year?` |
| `metadata.saved` | `metadataId` |
| `metadata.refreshed` | `metadataId` |

### Artifacts

| Event | Payload |
|---|---|
| `artifact.created` | `mediaFileId`, `artifactId`, `artifactType` |

### Markers

| Event | Payload |
|---|---|
| `media.markers.updated` | `mediaFileId`, `markerCount` |

### Playback

| Event | Payload |
|---|---|
| `playback.session.started` | `sessionId`, `mediaFileId` |
| `playback.session.ended` | `sessionId`, `mediaFileId`, `reason?` |
| `playback.lifecycle.started` | `sessionId`, `userId?`, `profileId`, `mediaFileId`, `mode: "direct-stream" \| "transcode"`, `videoCodec`, `audioCodec`, `videoBitrateKbps`, `audioStreamIndex`, `startedAt` |
| `playback.lifecycle.progress` | `profileId`, `mediaFileId`, `position`, `duration`, `progressPercent`, `audioStreamIndex?`, `subtitleId?`, `updatedAt` |
| `playback.lifecycle.stopped` | `sessionId`, `mediaFileId`, `reason`, `stoppedAt` |
| `playback.progress.updated` | `profileId`, `mediaFileId`, `position`, `duration`, `completed`, `audioStreamIndex?`, `subtitleId?` |
| `playback.paused` / `playback.resumed` | `sessionId`, `mediaFileId`, `profileId?`, `userId?`, `position?`, `isAutomated?` |
| `playback.completed` | the same fields as `playback.paused`, plus `metadataId?` **1.6** (the title that was completed) |
| `playback.seeked` **1.6** | `sessionId`, `position` (seconds) |

`playback.seeked` is emitted after the seek has been applied.

### Accounts and profiles **1.6**

| Event | Payload |
|---|---|
| `user.registered` | `userId` |
| `user.logged-in` | `userId`, `method: "password" \| "quick-connect" \| "api-key" \| "plugin"` |
| `user.logged-out` | `userId` |
| `user.password-changed` | `userId` |
| `user.two-factor-changed` | `userId`, `enabled` |
| `user.created` | `userId` |
| `user.updated` | `userId` |
| `user.deleted` | `userId` |
| `user.banned` | `userId`, `banned` |
| `profile.created` | `profileId`, `userId` |
| `profile.deleted` | `profileId`, `userId` |
| `profile.switched` | `profileId`, `userId` |

Each account and profile event fires after the change is stored.

### Downloads **1.6**

| Event | Payload |
|---|---|
| `download.completed` | `downloadId`, `profileId`, `mediaFileId` |
| `download.failed` | `downloadId`, `profileId`, `mediaFileId`, `reason` |

### Watchlist and ratings **1.6**

| Event | Payload |
|---|---|
| `watchlist.changed` | `profileId`, `metadataIds: string[]`, `action: "added" \| "removed" \| "cleared"` |
| `rating.changed` | `profileId`, `metadataId`, `rating: number \| null` |

### Settings **1.6**

| Event | Payload |
|---|---|
| `settings.updated` | `keys: string[]` — the keys the update stored |

### Notifications

| Event | Payload |
|---|---|
| `notification.created` | `notificationId`, `userId`, `profileId?`, `type`, `title`, `message?`, `link?`, `data?`, `sourcePluginId?` |

## Helper exports

```ts
import {
  createPluginEventPayload,
  type PluginEventDataMap,
  type PluginEventEnvelope,
  type PluginEventName,
  type PluginEventMap,
  type PluginEventHandler,
} from "@reelvault/sdk/plugin";
```

`createPluginEventPayload` builds the same frozen envelope production uses; the [testing host](/sdk/testing) calls it when you `host.emit(...)`.

## Hooks

`host.hooks.*` is the compatibility alias for the older import hooks; new plugins should prefer [`host.operations`](/plugins/operations). A hook intercepts a core pipeline **before** it completes. A handler may return a transformed candidate, return `undefined` to **keep the candidate unchanged**, or throw a rejection.

```ts
import { rejectPluginHook } from "@reelvault/sdk/plugin";

host.hooks.beforeMetadataSave(({ candidate }) => {
  if (isJunk(candidate)) return undefined;                    // keep the candidate as-is
  return { ...candidate, title: cleanup(candidate.title) };    // transform
});
```

### How the chain runs

- Handlers run in registration order. Each one receives the candidate from the previous handler, frozen, and a returned value replaces it for the next handler.
- After the chain, core checks what the chain returned against the rules below. A change to a field the hook may not change, or to a mutable field with an invalid value, **refuses the action** with `plugin.hook_candidate_invalid`.
- A handler that throws `rejectPluginHook(message)` refuses the action with `plugin.hook_rejected`. Any other exception, including a timeout, is logged and skipped; the chain continues with the last valid candidate.
- Search and ranking have no hook. Use the existing operations: `search.query`, `recommendations.rank` and `trending.rank` (see [Generated operations](/reference/plugin/generated/operations)).

### Refusal errors

| Code | HTTP | When |
|---|---|---|
| `plugin.hook_rejected` | `403` | A handler called `rejectPluginHook`. The error names the hook and the plugin (`params: { hook, plugin }`). |
| `plugin.hook_candidate_invalid` | `400` | The chain changed a field the hook may not change, or left a changed field with an invalid value. The error names the hook and the field (`params: { hook, field }`). |

A rejection is a deliberate veto, so it is not counted as a plugin failure. The one exception to "refused" is an invalid `beforeMediaRecognition` result, which drops the recognition instead (see the table below).

```ts
class PluginHookRejection extends Error {}
function rejectPluginHook(message: string): never;
```

### Hook reference

Field rules are the ones the server enforces at the call site. "May change" means the hook's result may differ from the candidate in those fields only.

#### Media and metadata

| Hook | Candidate | May change | Server rules for a changed value |
|---|---|---|---|
| `beforeMediaRecognition` | `{ type, title, year?, season?, episode?, episodeEnd? }` | `title`, `year`, `season`, `episode`, `episodeEnd` | `type` must stay the recognized type. `title` must not be blank. Numbers must be non-negative integers. A `tv_show` needs `season` and `episode`. An invalid result **drops the recognition** (no error code). |
| `beforeMetadataSave` | `MetadataCandidate` | title, original title, overview, tagline, release date, and artwork | The entity type, `identity.providerId` and `identity.externalId` must not change (`metadata.identity_change`). The title must not be blank and the entity type must match (`metadata.invalid_candidate`). Every artwork item needs a URL (`metadata.artwork_without_url`). Runs for metadata import, save and refresh. |
| `beforeArtifactCreate` | `{ mediaFileId, kind, contentType, size }` | `kind`, `contentType` | `mediaFileId` and `size` must not change. `kind` must be a known artifact kind (`plugin.artifact_candidate_invalid`). `contentType` must be one the artifact store serves. Runs after the quota check and before anything is written; a refused write leaves no file. |

#### Accounts and sessions

| Hook | Candidate | May change | Server rules |
|---|---|---|---|
| `beforeUserRegister` | `{ email, name, ip, headers }` | `email`, `name` | `email` must pass the registration email rule and `name` the username rule. `ip` and `headers` are read-only; the `cookie` and `authorization` headers are never passed to the hook. Runs on self-registration. |
| `beforeUserLogin` | `{ userId, email, ip, method }` | **nothing** (read-only) | The return value is ignored; the hook can only refuse the login with `rejectPluginHook`, and then no session is created. The server runs it for password sign-ins that complete through `/sign-in/email`, `/two-factor/verify-totp` or `/two-factor/verify-backup-code`, and for a quick connect sign-in when the pairing code is authorized, after the credentials were verified and before the session row is written. |
| `beforeUserCreate` | `{ email, name, role }` | `name`, `role` | `name` must pass the admin-create name rule. `role` must be `admin` or `user`. `email` is fixed. Runs when an administrator creates an account. |
| `beforeProfileCreate` | `{ userId, name }` | `name` | `name` must pass the profile name rule and be at most the profile name limit. Runs before the profile's policy and name checks, for a profile created by its owner, by an administrator, or as the first profile of a new account. |

`method` in `beforeUserLogin` is a `PluginLoginMethod`: `"password" \| "quick-connect" \| "api-key" \| "plugin"`. The server currently sends `"password"` and `"quick-connect"` to this hook.

#### Playback and downloads

| Hook | Candidate | May change | Server rules |
|---|---|---|---|
| `beforeStreamInit` | `{ profileId, mediaFileId, mode, maxBitrate, audioStreamIndex, subtitleId }` | `mode`, `maxBitrate`, `audioStreamIndex`, `subtitleId` | `mode` must be `direct-stream` or `transcode`, and a `transcode` may not go back to `direct-stream`. A changed `maxBitrate` must be a positive finite number that lowers the cap, or sets one where the client sent none (`maxBitrate` is in kbps). A changed `audioStreamIndex` must be one of the file's audio streams. A changed `subtitleId` must be one of the file's subtitles, or `null` for off. Applied by re-selecting the stream; the session must then carry the chosen values, or the change is refused. Runs when a session starts and when a running session is switched. |
| `beforeSeek` | `{ sessionId, position }` (seconds) | `position` | A changed position must be finite, not negative, and not beyond the file's duration when it is known. An unchanged position uses the core clamp. The hook never changes the session. |
| `beforeDownloadQueue` | `{ profileId, mediaFileId, quality }` | `quality` | A changed `quality` must be one of `original`, `1080p-high`, `720p-mobile` or `480p-low`. Runs before the download is queued. |

#### Notifications, libraries and settings

| Hook | Candidate | May change | Server rules |
|---|---|---|---|
| `beforeNotificationCreate` | `{ userId, profileId, type, title, message, data, skip? }` | `title`, `message`, `data`, `skip` | The recipient and `type` are fixed. A changed `title`, `message` or `data` must pass the create-notification schema. `skip: true` mutes the notification: it is not stored, no `notification.created` is emitted, and the caller gets no error. |
| `beforeLibraryCreate` | `{ name, type, paths: string[] }` | `name`, `paths` | `type` is fixed. `name` must not be empty and no path may be empty (`plugin.library_candidate_invalid`). Paths the plugin keeps keep their request options; new paths get defaults. Paths must exist and the name must be unique, checked after the hook. Runs before the library is created, outside any transaction. |
| `beforeSettingsUpdate` | `{ changes: Record<string, unknown> }` | the values in `changes`, and removing keys | A key the plugin did not receive cannot be added. A changed value must pass the same validation as client input; a removed key is dropped from the update. |

#### Hook examples

```ts
import { rejectPluginHook } from "@reelvault/sdk/plugin";

// Normalize a new account's email and refuse sign-ups from one domain.
host.hooks.beforeUserRegister(({ candidate }) => {
  if (candidate.email.endsWith("@blocked.example")) rejectPluginHook("Sign-ups from this domain are closed");
  return { ...candidate, email: candidate.email.trim().toLowerCase() };
});

// Mute notifications that carry no message.
host.hooks.beforeNotificationCreate(({ candidate }) => (candidate.message ? undefined : { ...candidate, skip: true }));
```

## See also

- [Generated events](/reference/plugin/generated/events) — event names from the SDK contract.
- [Generated operations](/reference/plugin/generated/operations) — operation ids, capabilities and phases.
- [Jobs, events & hooks](/plugins/jobs-and-events) — the guided tour.
- [Testing host](/sdk/testing) — emitting events in tests.
- [Realtime](/plugins/host-api#hostrealtime) — pushing to connected clients.
