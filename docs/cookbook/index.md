---
title: Plugin cookbook
description: Task-oriented, copy-pasteable plugin recipes for the current ReelVault SDK contract.
outline: [2, 3]
---

# Plugin cookbook

Recipes are **complete, small plugins** you can copy into a plugin directory, adapt, and test. Every recipe ships a full `plugin.json`, a full `index.ts`, a test file, the exact capability list, the error codes you are likely to meet, and the commands to run it.

Everything here targets SDK **1.4.0** / manifest `apiVersion: 2` (v1 is still accepted). Registrations still happen in `setup()`; `contributes` in the manifest is declarative metadata only.

## Recipes

| Recipe | What you get |
|---|---|
| [Metadata provider](/cookbook/metadata-provider) | A minimal `MetadataProvider` with a secret config field and guarded provider HTTP. |
| [Schema-only UI page](/cookbook/schema-page) | A `ui.json` page with a data source, form, call action and dialog, backed by plugin routes. |
| [Event subscriber](/cookbook/event-subscriber) | A typed `host.events.on` handler that stores data and survives failures. |
| [Routes & storage](/cookbook/route-storage) | User and admin routes with TypeBox validation and atomic `updateStored`. |
| [Job & scheduled task](/cookbook/job-task) | Progress, cancellation, dedupe, retries and a cron-style task. |
| [Analyzer + ffmpeg job](/cookbook/media-analyzer-ffmpeg) | Revision-keyed analysis cache, `captureStdout` and native marker writes. |
| [Notification channel](/cookbook/notification-channel) | An external delivery channel with its own timeout, retry and delivery log. |
| [Auth provider](/cookbook/auth-provider) | The current username/password `authProviders.register` contract. |
| [Operations before/after](/cookbook/operations-before-after) | Typed `search.query` interception, deliberate rejection, zero-cost path, hooks alias. |
| [Rooms / watch together](/cookbook/rooms-watch-together) | Membership-only room messages, chat, ready state, host-only playback control and a UI element. |
| [Public webhooks & SSE](/cookbook/public-webhooks-sse) | Signed public webhook with replay protection, plus an authenticated `sse()` stream. |
| [Testing a plugin](/cookbook/testing-plugin) | `createPluginTestHost` with declared capabilities, refusal tests, seeded ffmpeg/media and realtime capture. |

## How to use a recipe

1. Create a plugin directory (start from the standalone [`plugin-template`](https://github.com/ReelVault/plugin-template)) and copy the recipe's `plugin.json`, `index.ts`, any `ui.json`, and its `index.test.ts`.
2. Keep the capability list identical to the recipe's list until you add code that needs another capability. A v2 manifest needs a `permissions` entry with a reason for **every** capability.
3. Install dependencies, then run the recipe's checks:

```bash
bun install
bun run check   # plugin template: local preflight
bun test        # in-memory test host, no server or database
bun run build   # bundle the plugin entry (and UI, when present)
```

`bun run check` is the template's local preflight; `bun test` and `bun run build` also run in the plugin repo. The full checker runs from the [plugins workspace](https://github.com/ReelVault/plugins) (and in CI) with `bun scripts/check-plugin.ts --dir <dir>`; it checks capabilities against `host.*` calls, forbidden APIs and the deep UI schema. The docs site's own `bun run build` is a separate VitePress build.

## Reference pages

- [Generated capabilities](/reference/plugin/generated/capabilities) — every capability name and the operation that needs it.
- [Generated operations](/reference/plugin/generated/operations) — operation ids, phases and required capabilities.
- [Generated events](/reference/plugin/generated/events) — the event names from the SDK contract.
- [Generated limits](/reference/plugin/generated/limits) — storage, artifact, timeout and concurrency limits.

Guides behind the recipes: [Getting started](/plugins/getting-started), [Manifest & capabilities](/plugins/manifest), [Host API](/plugins/host-api), [Providers](/plugins/providers), [Jobs, events & hooks](/plugins/jobs-and-events), [Operations](/plugins/operations), [HTTP routes](/plugins/http-routes), [Configuration](/plugins/config), [Frontend (ui.json)](/plugins/ui), and [Testing host](/sdk/testing).

## Scope and "not available yet"

- Most recipes use authenticated `user`/`admin` routes. The dedicated [public webhooks & SSE](/cookbook/public-webhooks-sse) recipe covers `access: "public"` routes, `rawBody` verification and `sse()` streams; public routes are a separate capability and carry their own security obligations.
- [Rooms / watch together](/cookbook/rooms-watch-together) covers the `host.realtime.rooms` primitive: bounded, membership-only realtime with the fixed `plugin:<id>:room` event and `{ roomId, type, data }` payload.
- The auth recipe covers only the delivered username/password contract. Redirect/OIDC, device-code and claims/role mapping flows are **not available yet** — see [Auth provider](/cookbook/auth-provider).
- Only `isolation: "in-process"` is supported; `process` and `wasm` are reserved for later hardening.

## See also

- [Generated plugin reference](/reference/plugin/generated/capabilities)
- [Plugin host reference](/reference/plugin/host)
- [Testing host](/sdk/testing)
