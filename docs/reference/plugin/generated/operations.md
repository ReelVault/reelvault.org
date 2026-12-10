---
title: Generated operations
description: Operation ids, required capabilities and phases from the SDK contract.
outline: [2, 3]
---

# Generated operations

::: warning Generated page
Do not edit by hand. This page is generated from `../sdk/generated/plugin-contract.json` by `bun run generate:plugin-reference`; regenerate it after the SDK contract changes.
:::

Operations are typed interception points on `host.operations`. See the [operations guide](/plugins/operations) for the phase semantics.

| Operation | Capability | Phases |
|---|---|---|
| `search.query` | `searchHooks` | `before`, `around`, `after` |
| `recommendations.rank` | `discoveryHooks` | `before`, `around`, `after` |
| `trending.rank` | `discoveryHooks` | `before`, `around`, `after` |

## `search.query`

- Capability: `searchHooks`
- Phases: `before`, `around`, `after`

Minimal example:

```ts
import { type PluginOperationInput, type PluginOperationOutput } from "@reelvault/sdk/plugin";

// before — change the input, or return undefined to keep it as-is.
host.operations.before("search.query", (input) => {
	const next: PluginOperationInput<"search.query"> = { ...input };
	return next;
});

// around — wrap the core call; call next() exactly once.
host.operations.around("search.query", async (input, next) => {
	const output = await next();
	return output;
});

// after — change the final value, or return undefined to keep it as-is.
host.operations.after("search.query", (_input, output) => {
	const next: PluginOperationOutput<"search.query"> = { ...output };
	return next;
});
```

`before` and `after` may return `undefined` to keep the current value; `around` must return the operation's output. A `rejectPluginOperation(message)` stops the chain without counting it as a plugin failure.

## `recommendations.rank`

- Capability: `discoveryHooks`
- Phases: `before`, `around`, `after`

Minimal example:

```ts
import { type PluginOperationInput, type PluginOperationOutput } from "@reelvault/sdk/plugin";

// before — change the input, or return undefined to keep it as-is.
host.operations.before("recommendations.rank", (input) => {
	const next: PluginOperationInput<"recommendations.rank"> = { ...input };
	return next;
});

// around — wrap the core call; call next() exactly once.
host.operations.around("recommendations.rank", async (input, next) => {
	const output = await next();
	return output;
});

// after — change the final value, or return undefined to keep it as-is.
host.operations.after("recommendations.rank", (_input, output) => {
	const next: PluginOperationOutput<"recommendations.rank"> = { ...output };
	return next;
});
```

`before` and `after` may return `undefined` to keep the current value; `around` must return the operation's output. A `rejectPluginOperation(message)` stops the chain without counting it as a plugin failure.

## `trending.rank`

- Capability: `discoveryHooks`
- Phases: `before`, `around`, `after`

Minimal example:

```ts
import { type PluginOperationInput, type PluginOperationOutput } from "@reelvault/sdk/plugin";

// before — change the input, or return undefined to keep it as-is.
host.operations.before("trending.rank", (input) => {
	const next: PluginOperationInput<"trending.rank"> = { ...input };
	return next;
});

// around — wrap the core call; call next() exactly once.
host.operations.around("trending.rank", async (input, next) => {
	const output = await next();
	return output;
});

// after — change the final value, or return undefined to keep it as-is.
host.operations.after("trending.rank", (_input, output) => {
	const next: PluginOperationOutput<"trending.rank"> = { ...output };
	return next;
});
```

`before` and `after` may return `undefined` to keep the current value; `around` must return the operation's output. A `rejectPluginOperation(message)` stops the chain without counting it as a plugin failure.

SDK contract version: `1.5.0`.
