---
title: Jobs, events & hooks
description: Queue work with jobs and tasks, react to server events, intercept pipelines with hooks, send notifications.
outline: [2, 3]
---

# Jobs, events & hooks

Most plugins need to do work outside a request: fetch something in the background, react to a file being added, or adjust a title before it is saved. This page covers jobs, scheduled tasks, events, operations and the legacy hooks, plus notifications and realtime.

## Jobs

Custom jobs run in the server's worker queue — with retries, concurrency limits, progress reporting and cancellation. Register a definition, then enqueue work:

```ts
await host.jobs.register({
  name: "scan-subtitles",
  title: "Scan subtitles",
  description: "Fetches subtitles for newly added files",
  options: {
    attempts: 3,
    backoff: { type: "exponential", delayMs: 5_000 },
    concurrency: 1,        // serialize heavy work
    timeoutMs: 10 * 60_000,
    removeOnComplete: 50,
  },
  handler: async (job) => {
    // job.data — your payload, job.attempt — retry counter,
    // job.signal — AbortSignal (honor it!), job.logger — job-scoped logger
    for (const file of job.data.files) {
      if (job.signal.aborted) throw new Error("cancelled");
      await processFile(file);
      await job.updateProgress?.(percent);
    }
    return summary;
  },
});

// enqueue at runtime:
await host.jobs.enqueue("scan-subtitles", { files }, { dedupeKey: `scan:${libraryId}` });
await host.jobs.enqueueMany("scan-subtitles", files.map((file) => ({ data: { file } })), {
  operationId,               // groups the batch in the admin UI
});
```

Enqueue options: `dedupeKey` (skip duplicates), `priority`, `delayMs`, `attempts`, `backoff`, `operationId` (grouping), `reference: { type, id }` (link to an entity). The handler's return value (`string | undefined`) becomes the job result note visible in the admin panel.

**Habits that pay off:** run analyses (ffmpeg, correlations) with `concurrency: 1`, honour `signal`, and keep the event loop free — move heavy loops into a `Worker`.

## Scheduled tasks

Cron-style tasks show up in the admin task scheduler and can be triggered manually:

```ts
await host.tasks.register({
  id: "refresh-availability",
  name: "Refresh availability",
  description: "Checks requested titles against the library",
  defaultTriggers: [{ id: "hourly", type: "interval", intervalMinutes: 60 }],
  run: async () => "checked 42 requests",                   // result note
});
```

Requires the `jobs` capability. Triggers follow the shared `TaskTrigger` contract: `{ id, type: "startup" | "daily" | "weekly" | "interval", timeOfDay?, dayOfWeek?, intervalMinutes?, maxRuntimeMinutes? }` — the same shape administrators see and edit in the scheduled-tasks UI.

## Events

With the `eventHandler` capability you can subscribe to typed server events. The current event names are generated from the SDK contract in [Generated events](/reference/plugin/generated/events); payloads are typed by `PluginEventDataMap` in `@reelvault/sdk/plugin` and listed in [Plugin events](/reference/plugin/events). Handlers receive a frozen envelope (`eventId`, `payloadVersion: 1`, `occurredAt`, `correlationId`) plus event-specific fields:

```ts
host.events.on("media.file.ready", async ({ libraryId, mediaFileId, metadataId }) => {
  await maybeFulfillRequest(metadataId);
});
```

Events notify you **after** something happened; they cannot change the result. To intercept a pipeline before or after the core call, use [operations](#operations).

Two idioms worth copying:

- **Freshness**: key caches on `host.media.getRevision(id)` and invalidate on `media.file.technical-data-updated` (carries `size`, `sourceMtimeMs`, `audioChanged`).
- **Fulfillment**: watch `media.file.ready` and match against your own storage to implement "notify me when it lands in the library" flows.

When logging from a handler, keep the message constant and put volatile ids in structured metadata — see [Stable log messages](/cookbook/event-subscriber#stable-log-messages).

## Operations

`host.operations` is the main interception API: typed before/around/after handlers on named core operations. It requires the capability listed for the operation in [Generated operations](/reference/plugin/generated/operations). `host.hooks.*` remains as a compatibility alias for the older import hooks below.

```ts
host.operations.before("search.query", (input) => ({ ...input, limit: 10 }));
host.operations.after("search.query", (_input, output) => ({ ...output }));
```

A `before` or `after` handler that returns `undefined` keeps the current value unchanged. To abort the pipeline deliberately, call `rejectPluginOperation(message)`; it stops the chain without counting as a plugin failure. See [Operations](/plugins/operations) for phase semantics and the zero-cost path.

## Hooks (compatibility)

`host.hooks.*` predates `host.operations` and still intercepts the core import pipelines **before** they complete. A hook may transform the candidate (return the changed one); returning `undefined` **keeps the candidate unchanged**. To abort the operation entirely, veto it with `rejectPluginHook`:

```ts
import { rejectPluginHook } from "@reelvault/sdk/plugin";

host.hooks.beforeMetadataSave(({ candidate }) => {
  if (isJunk(candidate)) return undefined;        // keep the candidate as-is
  return { ...candidate, title: cleanup(candidate.title) };  // transform
});

host.hooks.beforeMediaRecognition(({ candidate }) => {
  if (candidate.year && candidate.year < 1900) rejectPluginHook("Year out of range");
});
```

| Hook | Pipeline |
|---|---|
| `beforeMediaRecognition` | filename → title recognition |
| `beforeMetadataSave` | metadata import, save and refresh |
| `beforeArtifactCreate` | artifact writes |
| `beforeUserRegister`, `beforeUserLogin` (read-only), `beforeUserCreate`, `beforeProfileCreate` **1.6** | sign-up, sign-in, account and profile creation |
| `beforeStreamInit`, `beforeSeek`, `beforeDownloadQueue` **1.6** | playback start and switch, seeks, download queueing |
| `beforeNotificationCreate` (can mute with `skip`), `beforeLibraryCreate`, `beforeSettingsUpdate` **1.6** | notifications, library creation, settings updates |

Each hook's candidate, the fields it may change and the rules core enforces are listed in [Plugin events & hooks](/reference/plugin/events#hook-reference).

`rejectPluginHook(message)` throws `PluginHookRejection` — the pipeline stops **without** counting the stop as a plugin failure. The server answers the refused action with `plugin.hook_rejected` (HTTP 403); a change a hook may not make, or an invalid value, is refused with `plugin.hook_candidate_invalid` (HTTP 400).

## Notifications

```ts
await host.notifications.create({
  userId,                     // recipient (profileId optional)
  type: "request.fulfilled",
  title: "Arrival is now available",
  message: "You requested it — start watching.",
  link: "/metadata/md-123",   // in-app link
  data: { metadataId: "md-123" },
});
```

Notifications are persisted, attributed to your plugin, and delivered over realtime to connected clients. Requires the `notification` capability; you can also observe `notification.created` like any other event.

To tell every administrator at once, use `createForAdmins` (1.3.0). It takes the same fields, except `userId`:

```ts
await host.notifications.createForAdmins({
  type: "bug.reported",
  title: "New bug report",
  link: "/admin/plugins",
});
```

Each recipient counts against the plugin's daily notification limit. If one delivery fails, the others still go out, and the first failure is reported back to your plugin.

## Realtime

For ephemeral push (live dashboards, presence) use [`host.realtime`](/plugins/host-api#hostrealtime) — `broadcast` / `sendToUser` / `sendToProfile` / `sendToSession`. Prefer notifications when the message should survive the socket.
