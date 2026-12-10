---
title: Generated capabilities
description: Capability names from the SDK contract and the operations that require them.
outline: [2, 3]
---

# Generated capabilities

::: warning Generated page
Do not edit by hand. This page is generated from `../sdk/generated/plugin-contract.json` by `bun run generate:plugin-reference`; regenerate it after the SDK contract changes.
:::

Capabilities are declared in `plugin.json` and asserted when a plugin touches a `host.*` API. Using an API without declaring its capability aborts loading. See [Manifest & capabilities](/plugins/manifest) for the field reference.

## How to declare

Add each capability you use to `capabilities`. A v2 manifest also needs a matching `permissions` entry with a reason for every capability:

```json
{
	"apiVersion": 2,
	"capabilities": ["jobs", "httpRoute"],
	"permissions": [
		{ "name": "jobs", "reason": "Queue background refreshes" },
		{ "name": "httpRoute", "reason": "Expose the plugin's settings endpoints" }
	]
}
```

The v2 coverage and reason checks are part of manifest validation; grant enforcement is implemented separately. See [Generated operations](/reference/plugin/generated/operations) for operation-specific requirements.

## Capabilities

| Capability | Operations that require it |
|---|---|
| `metadataProvider` | — |
| `providerAccess` | — |
| `subtitleProvider` | — |
| `mediaAnalyzer` | — |
| `mediaRead` | — |
| `mediaWrite` | — |
| `metadataRead` | — |
| `metadataWrite` | — |
| `historyRead` | — |
| `artifactsRead` | — |
| `artifactsWrite` | — |
| `ffmpegRun` | — |
| `markers` | — |
| `jobs` | — |
| `eventHandler` | — |
| `realtimeRooms` | — |
| `storage` | — |
| `httpRoute` | — |
| `httpPublicRoute` | — |
| `accessPolicy` | — |
| `notification` | — |
| `notificationChannel` | — |
| `httpFetch` | — |
| `playbackAuthorize` | — |
| `authProvider` | — |
| `searchHooks` | `search.query` |
| `discoveryHooks` | `recommendations.rank`, `trending.rank` |
| `pluginService` | — |
| `profilePolicy` | — |

SDK contract version: `1.5.0`.
