---
title: Cookbook — operations before/after
description: Typed search.query interception, deliberate rejection, zero-cost behavior and the hooks compatibility alias.
outline: [2, 3]
---

# Operations before/after

`host.operations` intercepts a named core call on its hot path. Only `search.query` exists in the current contract; it requires `searchHooks` and exposes `before`, `around` and `after`. Handlers are typed from `PluginOperationMap`, so the input and output shapes come from `PluginOperationInput<"search.query">` / `PluginOperationOutput<"search.query">`.

The older `host.hooks.*` surface remains as a compatibility alias for import hooks. It needs `eventHandler`, not `searchHooks`.

## `plugin.json`

```json
{
	"apiVersion": 2,
	"id": "org.example.search-rules",
	"name": "Search Rules",
	"version": "1.0.0",
	"description": "Caps search limits and rejects blank queries.",
	"entry": "./index.ts",
	"capabilities": ["searchHooks", "eventHandler"],
	"permissions": [
		{ "name": "searchHooks", "reason": "Intercepts search.query to cap limits and reject blank queries." },
		{ "name": "eventHandler", "reason": "Uses the host.hooks.beforeMetadataSave compatibility alias." }
	],
	"isolation": "in-process",
	"minServerVersion": "1.4.0",
	"contributes": {
		"operations": [
			{ "id": "search.query", "phase": "before" },
			{ "id": "search.query", "phase": "after" }
		]
	}
}
```

## `index.ts`

```ts
import {
	definePlugin,
	type PluginAfterHandler,
	type PluginBeforeHandler,
	rejectPluginOperation,
} from "@reelvault/sdk/plugin";

export const capLimit: PluginBeforeHandler<"search.query"> = (input) => ({ ...input, limit: 5 });

export const rejectBlank: PluginAfterHandler<"search.query"> = (input, output) => {
	if (input.q.trim() === "") rejectPluginOperation("Blank search query");
	return { ...output };
};

export default definePlugin({
	async setup(host) {
		host.operations.before("search.query", capLimit);
		host.operations.after("search.query", rejectBlank);

		// Compatibility alias (eventHandler capability). Returning undefined keeps
		// the candidate unchanged; rejectPluginHook would veto the import.
		host.hooks.beforeMetadataSave(({ candidate }) => ({ ...candidate, title: candidate.title.trim() }));
	},
});
```

`before` returns a new input (or `undefined` to keep the current one); `after` returns a new output (or `undefined`). Both receive frozen clones — mutate nothing. `around` wraps the core call and must call `next()` exactly once; it is not used here. `rejectPluginOperation(message)` stops the chain without counting as a plugin failure.

There is no cost when nobody contributes: if no handler is registered for an operation, the runner calls the core implementation directly — no clones, timeouts or priority bookkeeping. Returning `undefined` from a handler is likewise a no-op for the value.

## `index.test.ts`

```ts
import { describe, expect, test } from "bun:test";
import type { UniversalSearchResponse } from "@reelvault/sdk/common";
import { PluginOperationRejection } from "@reelvault/sdk/plugin";
import { createPluginTestHost } from "@reelvault/sdk/testing";
import plugin, { capLimit, rejectBlank } from "./index";

const CAPABILITIES = ["searchHooks", "eventHandler"] as const;
const EMPTY_OUTPUT: UniversalSearchResponse = {
	data: [],
	page: 1,
	limit: 10,
	total: 0,
	totalPages: 0,
	hasMore: false,
};

describe("search rules plugin", () => {
	test("registers only the phases it uses", async () => {
		const host = createPluginTestHost({ declaredCapabilities: CAPABILITIES });
		await plugin.setup(host);
		expect(host.registeredOperations).toEqual([
			{ id: "search.query", phase: "before" },
			{ id: "search.query", phase: "after" },
		]);
	});

	test("the before handler caps the limit", () => {
		expect(capLimit({ q: "arrival", limit: 50 })).toEqual({ q: "arrival", limit: 5 });
	});

	test("rejecting is a typed, deliberate stop", () => {
		expect(() => rejectBlank({ q: "   " }, EMPTY_OUTPUT)).toThrow(PluginOperationRejection);
		expect(rejectBlank({ q: "arrival" }, EMPTY_OUTPUT)).toEqual(EMPTY_OUTPUT);
	});

	test("operation registration is capability-gated", async () => {
		const host = createPluginTestHost({ declaredCapabilities: [] });
		await expect(plugin.setup(host)).rejects.toMatchObject({ code: "plugin.capability_undeclared" });
	});
});
```

The test host records `id`/`phase` registrations but does not run the core search pipeline, so the handler functions are exported and tested directly. `rejectPluginOperation` throws `PluginOperationRejection` — the host treats it as a controlled stop, not a plugin failure.

## Capabilities — exact list

| Capability | Why |
|---|---|
| `searchHooks` | Required by `host.operations` on `search.query` (both `before` and `after`). |
| `eventHandler` | Required by `host.hooks.beforeMetadataSave`, the compatibility alias shown here. |

If you drop the hooks example, drop `eventHandler` too. Operation ids and their capabilities are generated from the SDK contract — see [Generated operations](/reference/plugin/generated/operations).

## Not available yet

`search.query` is the **only** operation in the current SDK contract. There is no generic `host.operations.register` / custom operation id API and no operation for library scans or metadata saves; those pipelines are reachable through `host.hooks.*` only (see [Hooks](/reference/plugin/events#hooks)). Do not invent additional operation ids.

## Common error codes and fixes

| Code / symptom | Fix |
|---|---|
| `plugin.capability_undeclared` | Declare `searchHooks` for operations and `eventHandler` for hooks; add v2 `permissions`. |
| `plugin.hook_rejected` | A `rejectPluginHook` veto stopped an import pipeline deliberately; not a plugin failure. |
| `plugin.hook_candidate_invalid` | A hook changed a field it may not change, or an invalid value; see [Hook reference](/reference/plugin/events#hook-reference). |
| Hook timeout (no error code) | A hook that exceeded `hookTimeoutMs` is logged and skipped, not a refusal; do less work in the handler. |
| `plugin.registration_limit.*` | Operation handlers do not register entities, but routes/jobs/providers in the same plugin still have caps. |
| Handler runs in the wrong order | Priorities decide order; set `priority` in `contributes.operations` and keep handlers independent. |
| Mutating the given object has no effect | Inputs/outputs are frozen clones — return a new value. |
| `after` never runs | Only phases exposed by the operation are invoked; see [Generated operations](/reference/plugin/generated/operations). |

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
- [Operations](/plugins/operations) · [Jobs, events & hooks](/plugins/jobs-and-events#hooks) · [Host API](/plugins/host-api#hostoperations)
- [Cookbook index](/cookbook/)
