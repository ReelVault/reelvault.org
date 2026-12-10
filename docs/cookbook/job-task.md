---
title: Cookbook — job & scheduled task
description: Register a retried job and a scheduled task with progress, cancellation and dedupe.
outline: [2, 3]
---

# Job & scheduled task

Jobs run outside the request, in the server's worker queue. Their handler receives a typed `PluginJobContext`: `data`, `attempt`, `signal` (cancellation), `logger` and optional `updateProgress`. Scheduled tasks appear in the admin scheduler and can be triggered manually.

This recipe refreshes a list of cache ids one at a time, and a scheduled task queues the refresh with a dedupe key.

## `plugin.json`

```json
{
	"apiVersion": 2,
	"id": "org.example.refresh",
	"name": "Refresh",
	"version": "1.0.0",
	"description": "A retried job and an hourly scheduled task.",
	"entry": "./index.ts",
	"capabilities": ["jobs"],
	"permissions": [
		{ "name": "jobs", "reason": "Registers the refresh job and its hourly scheduled task." }
	],
	"isolation": "in-process",
	"minServerVersion": "1.4.0",
	"contributes": {
		"jobs": ["refresh.cache"]
	}
}
```

## `index.ts`

```ts
import { definePlugin } from "@reelvault/sdk/plugin";

interface RefreshData {
	ids: string[];
}

interface RefreshResult {
	done: number;
	aborted: boolean;
}

export const JOB = "refresh.cache";
export const TASK = "refresh.cache.hourly";

export default definePlugin({
	async setup(host) {
		await host.jobs.register<RefreshData, RefreshResult>({
			name: JOB,
			title: "Refresh cache",
			description: "Refreshes cache entries one at a time.",
			options: {
				attempts: 3,
				backoff: { type: "exponential", delayMs: 5_000 },
				concurrency: 1,
				timeoutMs: 60_000,
				removeOnComplete: 50,
			},
			handler: async (job) => {
				let done = 0;
				for (const id of job.data.ids) {
					if (job.signal.aborted) return { done, aborted: true };
					host.logger.debug("Refreshing cache entry", { id, attempt: job.attempt });
					done += 1;
					await job.updateProgress?.(Math.round((done / job.data.ids.length) * 100));
				}
				return { done, aborted: false };
			},
		});

		await host.tasks.register({
			id: TASK,
			name: "Refresh cache hourly",
			description: "Queues one deduplicated refresh per hour.",
			defaultTriggers: [{ id: "hourly", type: "interval", intervalMinutes: 60 }],
			run: async () => {
				const handle = await host.jobs.enqueue(JOB, { ids: ["alpha", "beta"] }, {
					dedupeKey: "refresh.cache.hourly",
					operationId: "refresh-cache",
					reference: { type: "cache", id: "all" },
				});
				return `queued ${handle.id}`;
			},
		});
	},
});
```

Notes:

- `attempts` and `backoff` are retried by the **server** worker; a handler must be safe to run more than once.
- `job.signal.aborted` is cooperative — check it between units of work. `updateProgress?.()` accepts a percentage; it is optional in the context.
- `dedupeKey` stops a second identical refresh from being queued while the first is still pending; `operationId` groups a batch in the admin UI. `enqueueMany` is available for batches.
- `defaultTriggers` follow the shared `TaskTrigger` shape: `{ id, type: "startup" | "daily" | "weekly" | "interval", timeOfDay?, dayOfWeek?, intervalMinutes?, maxRuntimeMinutes? }`.

## `index.test.ts`

```ts
import { describe, expect, test } from "bun:test";
import type { PluginJobDefinition } from "@reelvault/sdk/plugin";
import { createPluginTestHost } from "@reelvault/sdk/testing";
import plugin, { JOB, TASK } from "./index";

const CAPABILITIES = ["jobs"] as const;

async function setup() {
	const host = createPluginTestHost({ declaredCapabilities: CAPABILITIES });
	await plugin.setup(host);
	return host;
}

describe("refresh plugin", () => {
	test("registers the job and the task", async () => {
		const host = await setup();
		expect(host.registeredJobs.map((job) => job.name)).toEqual([JOB]);
		expect(host.registeredTasks.map((task) => task.id)).toEqual([TASK]);
	});

	test("reports progress and finishes normally", async () => {
		const host = await setup();
		expect(await host.runJob(JOB, { ids: ["a", "b", "c"] })).toEqual({ done: 3, aborted: false });
		expect(host.jobProgress.map((entry) => entry.percent)).toEqual([33, 67, 100]);
	});

	test("an aborted signal stops the handler", async () => {
		const host = await setup();
		const job: PluginJobDefinition | undefined = host.registeredJobs[0];
		if (job === undefined) throw new Error("Job was not registered");
		const controller = new AbortController();
		controller.abort();
		expect(
			await job.handler({
				taskId: "aborted-run",
				name: JOB,
				data: { ids: ["a"] },
				attempt: 1,
				signal: controller.signal,
				logger: host.logger,
			}),
		).toEqual({ done: 0, aborted: true });
	});

	test("the task enqueues a deduplicated job", async () => {
		const host = await setup();
		expect(await host.runTask(TASK)).toContain("queued ");
		expect(host.enqueuedJobs[0]).toMatchObject({ name: JOB, data: { ids: ["alpha", "beta"] } });
		expect(host.enqueuedJobs[0]?.options?.dedupeKey).toBe("refresh.cache.hourly");
		expect(host.enqueuedJobs[0]?.options?.operationId).toBe("refresh-cache");
	});
});
```

`runJob` drives the registered handler with a production-shaped context (`attempt: 1`, a live `AbortSignal`, progress capture). The test host does **not** simulate the worker's retry schedule; retries are exercised in staging. For a cancelled run, call the registered handler with an already-aborted signal, as above.

## Capabilities — exact list

| Capability | Why |
|---|---|
| `jobs` | Covers both `host.jobs.register` / `enqueue` and `host.tasks.register`. |

No `eventHandler` capability is needed — this plugin subscribes to no events. If you enqueue from an event, add `eventHandler` (see [Event subscriber](/cookbook/event-subscriber)).

## Common error codes and fixes

| Code / symptom | Fix |
|---|---|
| `plugin.capability_undeclared` | Add `jobs` to `capabilities` and to v2 `permissions`. |
| `plugin.registration_limit.jobs` / `plugin.registration_limit.scheduled_tasks` | At most 32 jobs and 32 scheduled tasks per plugin. |
| `plugin.job_not_found` | `enqueue`/`runJob` names must match a registered `job.name` exactly. |
| `plugin.task_not_found` | `runTask` id must match a registered task `id`. |
| `plugin.timeout` | A job exceeded `timeoutMs`; split it into smaller jobs or raise the bounded timeout. |
| Handler cancelled in production | Check `job.signal.aborted` between items and return a partial result rather than throwing. |
| Duplicate work | Pass a stable `dedupeKey`; do not rely on `attempts` to de-duplicate. |
| Retries did not happen | Retries are a worker concern — verify `options.attempts`/`backoff`; the test host runs the handler once. |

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
- [Jobs, events & hooks](/plugins/jobs-and-events#jobs) · [Host API](/plugins/host-api) · [Testing host](/sdk/testing)
- [Cookbook index](/cookbook/)
