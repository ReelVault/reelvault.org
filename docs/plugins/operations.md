---
title: Operations
description: Intercept core calls with typed before, around and after handlers.
outline: [2, 3]
---

# Operations

`host.operations` lets a plugin intercept a named core call on its hot path. It is the successor to `host.hooks.*`, which remains as a compatibility alias. Operation ids, required capabilities and available phases come from the SDK contract — see [Generated operations](/reference/plugin/generated/operations).

```ts
host.operations.before("search.query", (input) => ({ ...input, limit: 10 }));
host.operations.around("search.query", async (input, next) => await next());
host.operations.after("search.query", (_input, output) => ({ ...output }));
```

## The three phases

- **before** runs ahead of the core call. Return a new input to pass it on, or `undefined` to keep the current input unchanged. Handlers run in priority order, so each one sees the result of the previous one.
- **around** wraps the core call. Call `next()` exactly once; repeated calls reuse the same downstream promise, so the core work never runs twice. Return the operation's output. Around handlers are nested by priority.
- **after** runs once the core call has produced a value. It receives the (possibly transformed) input and the current output. Return a new output to replace it, or `undefined` to keep it unchanged. Later-priority handlers run first, each seeing the value produced by the previous one.

Handlers receive frozen clones of the input/output, so mutating the object they are given does not change the pipeline — return a new value instead.

## Final-value mutation

The value returned to the caller is the one left after the `after` chain, so `after` is the place to adjust a result before it reaches the UI or API. `around` can also change the result by returning a different value from `next()`. To stop the chain deliberately, throw `rejectPluginOperation(message)`; the stop is not counted as a plugin failure.

```ts
import { rejectPluginOperation } from "@reelvault/sdk/plugin";

host.operations.after("search.query", (input, output) => {
  if (input.q.trim() === "") rejectPluginOperation("Empty query");
  return { ...output };
});
```

## Events vs operations

[Events](/plugins/jobs-and-events#events) are notifications **after** something happened; `host.events.on` cannot change the result. Operations sit inside the call, so they can change the input, wrap the core work, or rewrite the output. They require the capability listed for that operation (for `search.query`, `searchHooks`) and are declared in `plugin.json` like any other capability.

## Zero cost when nothing contributes

If no plugin has registered a handler for an operation, the runner calls the core implementation directly — no clones, timeouts or priority bookkeeping. A handler that returns `undefined` also contributes no change to the value. Register only the phases you actually need.

## See also

- [Cookbook: operations before/after](/cookbook/operations-before-after) — a complete typed plugin with tests.
- [Cookbook: rooms / watch together](/cookbook/rooms-watch-together) — realtime room messages, a different extension surface from operations.
- [Cookbook: public webhooks & SSE](/cookbook/public-webhooks-sse) — signed public routes and streamed responses.
- [Generated operations](/reference/plugin/generated/operations) — ids, capabilities and phases from the SDK contract.
- [Generated capabilities](/reference/plugin/generated/capabilities) — the current capability names.
- [Host API](/plugins/host-api#hostoperations) — the `host.operations` signature.
- [Jobs, events & hooks](/plugins/jobs-and-events) — background work and event subscriptions.
