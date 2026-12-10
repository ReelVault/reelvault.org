---
title: Cookbook — testing a plugin
description: createPluginTestHost with declared capabilities, refusal tests, callRoute, runJob, seeded ffmpeg/media and realtime capture.
outline: [2, 3]
---

# Testing a plugin

`createPluginTestHost` is an in-memory `PluginHost`. It records registrations, validates routes, drives jobs and events, and enforces the same capability checks as production when you pass `declaredCapabilities`. No server, database or filesystem is involved.

This recipe is a plugin whose route enqueues a job, whose job reads a seeded revision, runs a seeded ffmpeg result and writes a marker, and whose event handler broadcasts realtime. Each part has a matching test.

## `plugin.json`

```json
{
	"apiVersion": 2,
	"id": "org.example.scan-demo",
	"name": "Scan Demo",
	"version": "1.0.0",
	"description": "A small plugin exercised entirely through the test host.",
	"entry": "./index.ts",
	"capabilities": ["httpRoute", "jobs", "mediaRead", "ffmpegRun", "markers", "eventHandler"],
	"permissions": [
		{ "name": "httpRoute", "reason": "Exposes the analyse endpoint." },
		{ "name": "jobs", "reason": "Queues and runs the scan job." },
		{ "name": "mediaRead", "reason": "Reads media files and source revisions." },
		{ "name": "ffmpegRun", "reason": "Runs the analysis command." },
		{ "name": "markers", "reason": "Writes the highlight marker." },
		{ "name": "eventHandler", "reason": "Broadcasts realtime updates on technical-data events." }
	],
	"isolation": "in-process",
	"minServerVersion": "1.4.0",
	"contributes": {
		"routes": [{ "method": "POST", "path": "/analyse", "access": "user" }],
		"jobs": ["scan"],
		"events": ["media.file.technical-data-updated"]
	}
}
```

## `index.ts`

```ts
import { definePlugin, ok, route, t } from "@reelvault/sdk/plugin";

const AnalyseBody = t.Object({ mediaFileId: t.String({ minLength: 1 }) });
export const JOB = "scan";

export default definePlugin({
	async setup(host) {
		await host.routes.register(
			route({
				method: "POST",
				path: "/analyse",
				access: "user",
				body: AnalyseBody,
				handler: async ({ body }) => {
					const handle = await host.jobs.enqueue(JOB, { mediaFileId: body.mediaFileId }, {
						dedupeKey: `scan:${body.mediaFileId}`,
					});
					return ok({ jobId: handle.id });
				},
			}),
		);

		await host.jobs.register<{ mediaFileId: string }, string>({
			name: JOB,
			handler: async (job) => {
				const revision = await host.media.getRevision(job.data.mediaFileId);
				if (revision === null) return "no-revision";
				const file = await host.media.get(job.data.mediaFileId);
				if (file === null || file.filePath === undefined) return "missing-path";
				await host.ffmpeg.runAnalyse(["-i", file.filePath, "-f", "null", "-"], { captureStdout: true });
				await host.markers.set(job.data.mediaFileId, [
					{ type: "highlight", startSeconds: 1, endSeconds: 2, source: "automatic" },
				]);
				await job.updateProgress?.(100);
				return "done";
			},
		});

		host.events.on("media.file.technical-data-updated", ({ mediaFileId }) => {
			host.realtime.broadcast("scan.updated", { mediaFileId });
		});
	},
});
```

## `index.test.ts`

```ts
import { describe, expect, test } from "bun:test";
import type { PluginCapabilityName } from "@reelvault/sdk/plugin";
import { createPluginTestHost } from "@reelvault/sdk/testing";
import plugin, { JOB } from "./index";

const CAPABILITIES: readonly PluginCapabilityName[] = [
	"httpRoute",
	"jobs",
	"mediaRead",
	"ffmpegRun",
	"markers",
	"eventHandler",
];
const USER = { id: "user-1", role: "user" } as const;

async function setup(capabilities: readonly PluginCapabilityName[] = CAPABILITIES) {
	const host = createPluginTestHost({ declaredCapabilities: capabilities });
	await plugin.setup(host);
	return host;
}

function seedMedia(host: ReturnType<typeof createPluginTestHost>): void {
	host.setMediaFile({ id: "mf-1", metadataId: "md-1", fileName: "ep.mkv", filePath: "/lib/ep.mkv", available: true });
	host.setMediaRevision("mf-1", { size: 42, sourceMtimeMs: 123, audioStreams: [] });
	host.setFfmpegAnalyseResult({ exitCode: 0, stdout: new Uint8Array([1, 2, 3]), stderr: "" });
}

describe("scan demo plugin", () => {
	test("callRoute validates the body and enqueues a deduplicated job", async () => {
		const host = await setup();
		const response = await host.callRoute("POST", "/analyse", { body: { mediaFileId: "mf-1" }, user: USER });
		expect(response.status).toBe(200);
		expect(host.enqueuedJobs[0]).toMatchObject({ name: JOB, data: { mediaFileId: "mf-1" } });
		expect(host.enqueuedJobs[0]?.options?.dedupeKey).toBe("scan:mf-1");

		await expect(host.callRoute("POST", "/analyse", { body: {}, user: USER })).rejects.toMatchObject({
			code: "plugin.route_request_invalid",
		});
	});

	test("runJob uses seeded media revision and ffmpeg output", async () => {
		const host = await setup();
		seedMedia(host);
		expect(await host.runJob(JOB, { mediaFileId: "mf-1" })).toBe("done");
		expect(host.jobProgress).toMatchObject([{ name: JOB, percent: 100 }]);
		expect(host.getAllMarkers("mf-1").map((marker) => marker.type)).toEqual(["highlight"]);
	});

	test("runJob without a seeded revision is skipped", async () => {
		const host = await setup();
		expect(await host.runJob(JOB, { mediaFileId: "mf-1" })).toBe("no-revision");
	});

	test("a missing capability is refused at the host call", async () => {
		const host = createPluginTestHost({ declaredCapabilities: ["httpRoute"] });
		await expect(plugin.setup(host)).rejects.toMatchObject({ code: "plugin.capability_undeclared" });
	});

	test("realtime captures production-shaped event names", async () => {
		const host = await setup();
		await host.emit("media.file.technical-data-updated", {
			mediaFileId: "mf-1",
			size: 42,
			sourceMtimeMs: 123,
			audioChanged: false,
		});
		expect(host.realtimeBroadcasts[0]?.rawType).toBe("scan.updated");
		expect(host.realtimeBroadcasts[0]?.type).toBe("plugin:test-plugin:scan.updated");
		expect(host.realtimeBroadcasts[0]?.payload).toEqual({ mediaFileId: "mf-1" });
	});
});
```

`declaredCapabilities` mirrors `plugin.json`: omit a capability and the first `host.*` call that needs it rejects with `plugin.capability_undeclared`. Passing no `declaredCapabilities` at all keeps the old permissive host — always pass it in new tests.

## What the test host gives you

| Driver / seed | Purpose |
|---|---|
| `createPluginTestHost(config)` | `config` becomes `host.config`; `declaredCapabilities` decides capability enforcement. |
| `callRoute(method, path, request)` | Resolves a registered route, validates body/query/params, checks access and response schema. |
| `runJob(name, data, options?)` | Runs a registered handler with `attempt: 1`, an `AbortSignal` and progress capture. |
| `runTask(id)` | Runs a registered scheduled task's `run()`. |
| `emit(event, input)` | Fires a typed event at handlers with the production envelope; isolates failures. |
| `setMediaFile` / `setAllMediaFiles` / `setEpisodeFilesBySeason` | Seed media lookups and paging. |
| `setMediaRevision(id, revision)` | Seed the source-revision fingerprint used for cache freshness. |
| `setFfmpegAnalyseResult` / `resetFfmpegAnalyseResult` | Seed or reset `ffmpeg.runAnalyse` output. |
| `deliverToChannels(notification)` | Dispatch to registered notification channels. |
| `realtimeBroadcasts`, `realtimeToUsers`, `realtimeToProfiles`, `realtimeToSessions` | Captured realtime calls with production-shaped `type` and the unprefixed `rawType`. |
| `registeredProviders`, `registeredJobs`, `registeredRoutes`, `registeredOperations`, `enqueuedJobs`, `jobProgress` | Registration and side-effect records. |

The in-memory host cannot safely fake `mediaWrite` or `metadataWrite`: with those capabilities declared the slots exist but reject with `plugin.test_host_unsupported`. Test those paths in staging.

## Capabilities — exact list

| Capability | Why |
|---|---|
| `httpRoute` | `host.routes.register`. |
| `jobs` | `host.jobs.enqueue` and `host.jobs.register`. |
| `mediaRead` | `host.media.getRevision` and `host.media.get`. |
| `ffmpegRun` | `host.ffmpeg.runAnalyse`. |
| `markers` | `host.markers.set`. |
| `eventHandler` | `host.events.on` and `host.realtime.broadcast`. |

The test's `declaredCapabilities` array is the same list — keep them in sync with `plugin.json`.

## Common error codes and fixes

| Code / symptom | Fix |
|---|---|
| `plugin.capability_undeclared` | Add the missing capability to both `plugin.json` and the test host config. |
| `plugin.route_request_invalid` | Supply body/query values that match the TypeBox schemas. |
| `plugin.route_forbidden` | Provide a `user` with the right role for the route's `access` level. |
| `plugin.route_not_found` | Register the route in `setup()` before calling `callRoute`. |
| `plugin.job_not_found` / `plugin.task_not_found` | Use the exact registered name/id. |
| `plugin.marker_invalid_range` | Seed a valid marker range and a media file with `setMediaFile` first. |
| `plugin.test_host_unsupported` | `mediaWrite`/`metadataWrite` are intentionally not implemented in memory. |
| `plugin.storage.invalid_key` | Test host and server share the key pattern `^[A-Za-z0-9][A-Za-z0-9._-]*$`. |
| Realtime `type` looks prefixed | Expected: production namespaces it as `plugin:test-plugin:<type>`; assert `rawType` for the value you passed. |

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
- [Testing host](/sdk/testing) · [Manifest & capabilities](/plugins/manifest) · [Host API](/plugins/host-api)
- [Cookbook index](/cookbook/)
