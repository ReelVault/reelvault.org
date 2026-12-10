---
title: Cookbook — routes & storage
description: User and admin HTTP routes with TypeBox validation and atomic updateStored writes.
outline: [2, 3]
---

# Routes & storage

Plugin routes live under `/v1/plugins/<pluginId>/*`. The host resolves authentication before dispatch; your handler receives the caller in `request.user`. Attach TypeBox schemas and the host validates input and gives your handler statically typed values.

This recipe keeps a small vote tally in per-plugin storage. `updateStored` is an atomic, validated read-modify-write — no plugin-side locking.

## `plugin.json`

```json
{
	"apiVersion": 2,
	"id": "org.example.polls",
	"name": "Polls",
	"version": "1.0.0",
	"description": "A typed vote tally with user and admin routes.",
	"entry": "./index.ts",
	"capabilities": ["httpRoute", "storage"],
	"permissions": [
		{ "name": "httpRoute", "reason": "Exposes the vote and tally endpoints." },
		{ "name": "storage", "reason": "Stores the vote tally atomically." }
	],
	"isolation": "in-process",
	"minServerVersion": "1.4.0",
	"contributes": {
		"routes": [
			{ "method": "GET", "path": "/tally", "access": "user" },
			{ "method": "POST", "path": "/vote", "access": "user" },
			{ "method": "POST", "path": "/reset", "access": "admin" }
		]
	}
}
```

## `index.ts`

```ts
import { definePlugin, ok, route, t, updateStored } from "@reelvault/sdk/plugin";

export const Tally = t.Object({ counts: t.Record(t.String(), t.Number()) });
const VoteBody = t.Object({ choice: t.Union([t.Literal("a"), t.Literal("b")]) });
const TallyQuery = t.Object({ choice: t.Optional(t.Union([t.Literal("a"), t.Literal("b")])) });
const KEY = "polls.tally";

export default definePlugin({
	async setup(host) {
		await host.routes.register(
			route({
				method: "GET",
				path: "/tally",
				access: "user",
				query: TallyQuery,
				response: Tally,
				handler: async ({ query }) => {
					const state = await updateStored(host.storage, KEY, Tally, (current) => current ?? { counts: {} });
					const counts = query.choice === undefined ? state.counts : { [query.choice]: state.counts[query.choice] ?? 0 };
					return ok({ counts });
				},
			}),
		);

		await host.routes.register(
			route({
				method: "POST",
				path: "/vote",
				access: "user",
				body: VoteBody,
				response: Tally,
				handler: async ({ body }) =>
					ok(
						await updateStored(host.storage, KEY, Tally, (current) => {
							const counts = current?.counts ?? {};
							return { counts: { ...counts, [body.choice]: (counts[body.choice] ?? 0) + 1 } };
						}),
					),
			}),
		);

		await host.routes.register(
			route({
				method: "POST",
				path: "/reset",
				access: "admin",
				handler: async () => ok(await updateStored(host.storage, KEY, Tally, () => ({ counts: {} }))),
			}),
		);
	},
});
```

`route(...)` carries the TypeBox static types into the handler, so `body.choice` is `"a" | "b"`. `access: "admin"` is enforced before the handler runs; never trust a client-supplied user or role. For your own domain errors return `fail(status, code, params?)` — for example `return fail(409, "poll.closed")` — instead of inventing a new response shape.

## `index.test.ts`

```ts
import { describe, expect, test } from "bun:test";
import { readStored } from "@reelvault/sdk/plugin";
import { createPluginTestHost } from "@reelvault/sdk/testing";
import plugin, { Tally } from "./index";

const CAPABILITIES = ["httpRoute", "storage"] as const;
const USER = { id: "user-1", role: "user" } as const;
const ADMIN = { id: "admin-1", role: "admin" } as const;

async function setup() {
	const host = createPluginTestHost({ declaredCapabilities: CAPABILITIES });
	await plugin.setup(host);
	return host;
}

describe("polls plugin", () => {
	test("increments the tally atomically", async () => {
		const host = await setup();
		await host.callRoute("POST", "/vote", { body: { choice: "a" }, user: USER });
		await host.callRoute("POST", "/vote", { body: { choice: "a" }, user: USER });
		await host.callRoute("POST", "/vote", { body: { choice: "b" }, user: USER });

		expect((await host.callRoute("GET", "/tally", { user: USER })).body).toMatchObject({ counts: { a: 2, b: 1 } });
		expect((await host.callRoute("GET", "/tally", { query: { choice: "b" }, user: USER })).body).toMatchObject({
			counts: { b: 1 },
		});
	});

	test("rejects invalid input and non-admin resets", async () => {
		const host = await setup();
		await expect(host.callRoute("POST", "/vote", { body: { choice: "c" }, user: USER })).rejects.toMatchObject({
			code: "plugin.route_request_invalid",
		});
		await expect(host.callRoute("POST", "/reset", { user: USER })).rejects.toMatchObject({ code: "plugin.route_forbidden" });
		expect((await host.callRoute("POST", "/reset", { user: ADMIN })).body).toMatchObject({ counts: {} });
	});

	test("reset replaces the stored value", async () => {
		const host = await setup();
		await host.callRoute("POST", "/vote", { body: { choice: "a" }, user: USER });
		await host.callRoute("POST", "/reset", { user: ADMIN });
		expect(await readStored(host.storage, "polls.tally", Tally)).toEqual({ counts: {} });
	});
});
```

`callRoute` applies the same validation, access checks and response-schema checks as production, so these assertions cover the real request path.

## Capabilities — exact list

| Capability | Why |
|---|---|
| `httpRoute` | All three routes are registered through `host.routes.register`. |
| `storage` | The tally is written with `updateStored` on `host.storage`. |

## Common error codes and fixes

| Code / symptom | Fix |
|---|---|
| `plugin.capability_undeclared` | Declare `httpRoute` and `storage`, with matching v2 `permissions`. |
| `plugin.registration_limit.routes` | A plugin can register at most 64 routes; consolidate paths where possible. |
| `plugin.route_request_invalid` | Body/query/params did not match their TypeBox schema; check `params.part` in the error. |
| `plugin.route_response_invalid` | The handler must return a response object (`ok(...)`, `created(...)`, `fail(...)` or `{ status, body }`). |
| `plugin.route_response_schema` | Align the returned body with the `response` schema (`Tally` here). |
| `plugin.route_forbidden` | The caller lacks the route's `access` level; use an admin identity for `/reset`. |
| `plugin.route_not_found` | Method/path must match a registered route — including `:id` params. |
| `plugin.storage.invalid_key` / `plugin.storage.value_too_large` | Keys must match `^[A-Za-z0-9][A-Za-z0-9._-]*$`; values are capped at 64 KiB. |
| Own codes (e.g. `poll.closed`) | Return them with `fail(status, code, params?)` so clients can branch on `code`. |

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
- [HTTP routes](/plugins/http-routes) · [Host API](/plugins/host-api#hoststorage) · [Configuration](/plugins/config)
- [Cookbook index](/cookbook/)
