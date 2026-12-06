---
title: Generated events
description: Event names from the SDK contract, with a link to payload types and worked handler examples.
outline: [2, 3]
---

# Generated events

::: warning Generated page
Do not edit by hand. This page is generated from `../sdk/generated/plugin-contract.json` by `bun run generate:plugin-reference`; regenerate it after the SDK contract changes.
:::

::: tip Payload shapes
This page lists names only. The full payload map, handler envelope and more examples are in [Plugin events & hooks](/reference/plugin/events).
:::

Payload types live in `@reelvault/sdk/plugin` (`PluginEventDataMap`).

## Event names

- `plugin.enabled`
- `plugin.disabled`
- `library.scan.started`
- `library.scan.completed`
- `media.file.discovered`
- `media.file.ready`
- `media.file.unavailable`
- `metadata.search.requested`
- `metadata.saved`
- `metadata.refreshed`
- `artifact.created`
- `notification.created`
- `playback.session.started`
- `playback.session.ended`
- `playback.lifecycle.started`
- `playback.lifecycle.progress`
- `playback.lifecycle.stopped`
- `playback.progress.updated`
- `playback.paused`
- `playback.resumed`
- `playback.completed`
- `media.file.identified`
- `media.file.technical-data-updated`
- `media.markers.updated`
- `user.registered`
- `user.logged-in`
- `user.logged-out`
- `user.password-changed`
- `user.two-factor-changed`
- `user.created`
- `user.updated`
- `user.deleted`
- `user.banned`
- `profile.created`
- `profile.deleted`
- `profile.switched`
- `playback.seeked`
- `download.completed`
- `download.failed`
- `watchlist.changed`
- `rating.changed`
- `library.created`
- `library.deleted`
- `settings.updated`
- `media.file.reassigned`
- `media.file.deleted`

## Worked payload example

A handler receives its event payload merged with the envelope; destructure the fields you need:

```ts
host.events.on("media.file.technical-data-updated", ({ mediaFileId, size, sourceMtimeMs, audioChanged }) => {
  host.logger.info("Technical data changed", { mediaFileId, size, sourceMtimeMs, audioChanged });
});

host.events.on("media.file.ready", ({ libraryId, mediaFileId, metadataId }) => {
  host.logger.info("Media file ready", { libraryId, mediaFileId, metadataId });
});
```

`size`, `sourceMtimeMs` and `audioChanged` are the source revision's freshness fingerprint ([Host API](/plugins/host-api#hostmedia)); see [Plugin events & hooks](/reference/plugin/events) for every payload.

SDK contract version: `1.5.0`.
