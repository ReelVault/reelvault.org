---
title: Cookbook — event subscriber
description: Subscribe to a typed server event, persist the result and handle failures safely.
outline: [2, 3]
---

# Event subscriber

Events are notifications **after** something happened. Handlers receive a frozen payload typed by `PluginEventDataMap`; they are isolated and time-boxed by the host (default 5 s), so a throwing handler never breaks the publisher.

This recipe records `media.file.ready` ids in plugin storage, de-duplicated and bounded.

## `plugin.json`

```json
{
	"apiVersion": 2,
	"id": "org.example.ready-log",
	"name": "Ready Log",
	"version": "1.0.0",
	"description": "Records media files as they become ready.",
	"entry": "./index.ts",
	"capabilities": ["eventHandler", "storage"],
	"permissions": [
		{ "name": "eventHandler", "reason": "Subscribes to the media.file.ready event." },
		{ "name": "storage", "reason": "Persists the de-duplicated list of ready file ids." }
	],
	"isolation": "in-process",
	"minServerVersion": "1.4.0",
	"contributes": {
		"events": ["media.file.ready"]
	}
}
```

## `index.ts`

```ts
import { definePlugin, t, updateStored } from "@reelvault/sdk/plugin";

export const Seen = t.Object({ mediaFileIds: t.Array(t.String()) });
export const KEY = "ready.media_file_ids";

export default definePlugin({
	async setup(host) {
		host.events.on("media.file.ready", async ({ mediaFileId, metadataId }) => {
			try {
				await updateStored(host.storage, KEY, Seen, (current) => {
					const ids = current?.mediaFileIds ?? [];
					if (ids.includes(mediaFileId)) return { mediaFileIds: ids };
					return { mediaFileIds: [...ids, mediaFileId].slice(-100) };
				});
				host.logger.info("Recorded ready media file", { mediaFileId, metadataId });
			} catch (error) {
				// Keep the handler safe: the host isolates failures, but a storage
				// outage must not turn into an unhandled rejection either.
				host.logger.warn("Could not record ready media file", {
					error: error instanceof Error ? error.message : String(error),
				});
			}
		});
	},
});
```

`updateStored` validates the value with TypeBox and applies the updater under the host's per-key lock, so concurrent events cannot lose an update. Returning `undefined` from an event handler is normal; events cannot change the pipeline that emitted them — use [operations](/plugins/operations) for that.

### Stable log messages

Use a **constant, human-readable message** as the first argument to `host.logger.*` (`host.logger.info(message, meta?)`), so log aggregation can group events by message. Put volatile identifiers (`mediaFileId`, `metadataId`, `eventId`) and error details in the structured metadata object instead of interpolating them into the message. Never log payload secrets — tokens, API keys or secret config values belong nowhere in logs; log that a secret was used, not its value.

## `index.test.ts`

```ts
import { describe, expect, spyOn, test } from "bun:test";
import { readStored } from "@reelvault/sdk/plugin";
import { createPluginTestHost } from "@reelvault/sdk/testing";
import plugin, { KEY, Seen } from "./index";

const CAPABILITIES = ["eventHandler", "storage"] as const;

async function setup() {
	const host = createPluginTestHost({ declaredCapabilities: CAPABILITIES });
	await plugin.setup(host);
	return host;
}

describe("ready log plugin", () => {
	test("records each ready file once", async () => {
		const host = await setup();
		await host.emit("media.file.ready", { libraryId: "lib-1", mediaFileId: "mf-1", metadataId: "md-1" });
		await host.emit("media.file.ready", { libraryId: "lib-1", mediaFileId: "mf-1", metadataId: "md-1" });
		await host.emit("media.file.ready", { libraryId: "lib-2", mediaFileId: "mf-2", metadataId: "md-2" });

		expect(await readStored(host.storage, KEY, Seen)).toEqual({ mediaFileIds: ["mf-1", "mf-2"] });
	});

	test("a storage failure does not reject the emit", async () => {
		const host = await setup();
		spyOn(host.storage, "update").mockImplementation(async () => {
			throw new Error("storage offline");
		});

		await expect(
			host.emit("media.file.ready", { libraryId: "lib-1", mediaFileId: "mf-3", metadataId: "md-3" }),
		).resolves.toBeUndefined();
	});
});
```

`emit` wraps the payload in the same envelope as production (`eventId`, `payloadVersion: 1`, `occurredAt`, `correlationId`) and isolates handler failures, exactly like the server bus.

## Capabilities — exact list

| Capability | Why |
|---|---|
| `eventHandler` | `host.events.on`; also the capability behind `host.hooks.*`, `host.operations.*` and `host.realtime.*`. |
| `storage` | `host.storage.update` through `updateStored`. |

## Common error codes and fixes

| Code / symptom | Fix |
|---|---|
| `plugin.capability_undeclared` | Declare `eventHandler` and `storage` (plus v2 `permissions` reasons). |
| `plugin.timeout` | A handler exceeded `eventHandlerTimeoutMs` (default 5000 ms); keep work short and queue jobs for long work. |
| `plugin.storage.invalid_key` | Use a key matching `^[A-Za-z0-9][A-Za-z0-9._-]*$` — `ready.media_file_ids` is valid. |
| `plugin.storage.value_too_large` | Cap stored lists (this recipe keeps 100 ids) below the 64 KiB value limit. |
| `plugin.storage_corrupt` | Stored JSON no longer matches the schema: migrate old data or use a new key after an upgrade. |
| Handler never runs | Confirm the event name is in [Generated events](/reference/plugin/generated/events) and that the plugin is enabled. |
| Need to change the event's outcome | Events are after-the-fact; use [`host.operations`](/cookbook/operations-before-after) instead. |

## Run it

```bash
bun install
bun run check
bun test
bun run build
```

`bun run check` is the plugin template's local preflight. The full checker runs from the [plugins workspace](https://github.com/ReelVault/plugins) (and in CI) with `bun scripts/check-plugin.ts --dir <dir>`.

## See also

- [Generated capabilities](/reference/plugin/generated/capabilities) · [Generated operations](/reference/plugin/generated/operations) · [Generated events](/reference/plugin/generated/events) · [Generated limits](/reference/plugin/generated/limits)
- [Jobs, events & hooks](/plugins/jobs-and-events#events) · [Plugin events reference](/reference/plugin/events) · [Host API](/plugins/host-api#hoststorage)
- [Cookbook index](/cookbook/)
