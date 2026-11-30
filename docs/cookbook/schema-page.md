---
title: Cookbook — schema-only UI page
description: A declarative page with a data source, form, call action and dialog, backed by plugin routes.
outline: [2, 3]
---

# Schema-only UI page

A schema surface is **data** rendered by the host's own components. There is no frontend bundle: `ui.json` declares a page, its named data sources, fields and buttons; the buttons call your plugin's HTTP routes through the host bridge.

This recipe builds a tiny notes page. Paths in `ui.json` are plugin-relative — the host prefixes `/v1/plugins/<pluginId>`.

## `plugin.json`

```json
{
	"apiVersion": 2,
	"id": "org.example.notes",
	"name": "Notes",
	"version": "1.0.0",
	"description": "A schema-only notes page.",
	"entry": "./index.ts",
	"capabilities": ["httpRoute", "storage"],
	"permissions": [
		{ "name": "httpRoute", "reason": "Serves the notes endpoints used by the page and dialog." },
		{ "name": "storage", "reason": "Persists the plugin's notes between requests." }
	],
	"isolation": "in-process",
	"minServerVersion": "1.4.0",
	"contributes": {
		"routes": [
			{ "method": "GET", "path": "/notes", "access": "user" },
			{ "method": "POST", "path": "/notes", "access": "user" },
			{ "method": "DELETE", "path": "/notes/:id", "access": "admin" }
		],
		"ui": "./ui.json"
	}
}
```

## `index.ts`

```ts
import { definePlugin, ok, route, t, updateStored } from "@reelvault/sdk/plugin";

const Note = t.Object({ id: t.String(), text: t.String() });
const Notes = t.Object({ items: t.Array(Note) });
const CreateBody = t.Object({ text: t.String({ minLength: 1, maxLength: 200 }) });
const ListQuery = t.Object({ prefix: t.Optional(t.String()) });
const IdParams = t.Object({ id: t.String() });
const KEY = "notes.items";

export default definePlugin({
	async setup(host) {
		await host.routes.register(
			route({
				method: "GET",
				path: "/notes",
				access: "user",
				query: ListQuery,
				response: Notes,
				handler: async ({ query }) => {
					const stored = await updateStored(host.storage, KEY, Notes, (current) => current ?? { items: [] });
					return ok({ items: stored.items.filter((note) => note.text.startsWith(query.prefix ?? "")) });
				},
			}),
		);

		await host.routes.register(
			route({
				method: "POST",
				path: "/notes",
				access: "user",
				body: CreateBody,
				response: Note,
				handler: async ({ body }) => {
					const note = { id: crypto.randomUUID(), text: body.text };
					await updateStored(host.storage, KEY, Notes, (current) => ({
						items: [...(current?.items ?? []), note].slice(-50),
					}));
					return ok(note);
				},
			}),
		);

		await host.routes.register(
			route({
				method: "DELETE",
				path: "/notes/:id",
				access: "admin",
				params: IdParams,
				handler: async ({ params }) => {
					await updateStored(host.storage, KEY, Notes, (current) => ({
						items: (current?.items ?? []).filter((note) => note.id !== params.id),
					}));
					return ok({ deleted: params.id });
				},
			}),
		);
	},
});
```

## `ui.json`

```json
{
	"name": "Notes",
	"version": "1.0.0",
	"pages": [
		{
			"id": "notes",
			"path": "notes",
			"name": "Notes",
			"icon": "NotebookPen",
			"nav": "user",
			"schema": {
				"data": {
					"notes": { "path": "/notes" }
				},
				"body": [
					{ "type": "heading", "text": "Notes", "level": 2 },
					{
						"type": "table",
						"source": "notes",
						"columns": [{ "label": "Text", "value": "text" }],
						"empty": "No notes yet."
					},
					{ "type": "field", "name": "text", "input": "text", "label": "New note", "required": true },
					{
						"type": "button",
						"label": "Add note",
						"action": {
							"type": "call",
							"path": "/notes",
							"method": "POST",
							"body": { "text": "{{form.text}}" },
							"successToast": "Saved",
							"refresh": ["notes"]
						}
					},
					{
						"type": "button",
						"label": "About notes",
						"variant": "ghost",
						"action": { "type": "openDialog", "dialog": "notes-help" }
					}
				]
			}
		}
	],
	"dialogs": [
		{
			"id": "notes-help",
			"title": "About notes",
			"size": "sm",
			"schema": {
				"body": [
					{ "type": "text", "text": "Notes are stored per plugin and capped at 50 entries." },
					{ "type": "button", "label": "Close", "action": { "type": "close" } }
				]
			}
		}
	]
}
```

Notes:

- `data` declares named GET sources fetched on mount and by `refresh`. A `table` references them with `source`.
- A `field` contributes to the surface form; the `call` action interpolates it with <span v-pre>`{{form.text}}`</span>.
- `openDialog` targets a dialog id in the same manifest. No `entry` module is needed because no surface uses `tag`.

## `index.test.ts`

```ts
import { describe, expect, test } from "bun:test";
import type { ReelVaultPlugin } from "@reelvault/sdk/plugin";
import { createPluginTestHost } from "@reelvault/sdk/testing";
import ui from "./ui.json";
import plugin from "./index";

const USER = { id: "user-1", role: "user" } as const;
const ADMIN = { id: "admin-1", role: "admin" } as const;
const underTest: ReelVaultPlugin = plugin;

async function setup() {
	const host = createPluginTestHost({ declaredCapabilities: ["httpRoute", "storage"] });
	await underTest.setup(host);
	return host;
}

describe("notes plugin", () => {
	test("declares one schema page and one dialog", () => {
		expect(ui.pages?.map((page) => page.id)).toEqual(["notes"]);
		expect(ui.dialogs?.map((dialog) => dialog.id)).toEqual(["notes-help"]);
	});

	test("creates and lists notes through the typed routes", async () => {
		const host = await setup();
		expect((await host.callRoute("POST", "/notes", { body: { text: "Hello" }, user: USER })).status).toBe(200);
		const listed = await host.callRoute("GET", "/notes", { query: { prefix: "He" }, user: USER });
		expect(listed.body).toMatchObject({ items: [{ text: "Hello" }] });
	});

	test("validates bodies and enforces admin access", async () => {
		const host = await setup();
		await expect(host.callRoute("POST", "/notes", { body: { text: "" }, user: USER })).rejects.toMatchObject({
			code: "plugin.route_request_invalid",
		});
		await expect(host.callRoute("DELETE", "/notes/x", { user: USER })).rejects.toMatchObject({ code: "plugin.route_forbidden" });
		expect((await host.callRoute("DELETE", "/notes/x", { user: ADMIN })).status).toBe(200);
	});
});
```

## Capabilities — exact list

| Capability | Why |
|---|---|
| `httpRoute` | All three routes are registered through `host.routes.register`. |
| `storage` | Notes are kept in the plugin's per-plugin key/value namespace via `updateStored`. |

`ui.json` needs **no capability**: schema surfaces are host-rendered data, and their actions call your own routes. `DELETE /notes/:id` is `access: "admin"`; there is no unauthenticated route in this recipe.

## Common error codes and fixes

| Code / symptom | Fix |
|---|---|
| `plugin.capability_undeclared` | Declare `httpRoute` and/or `storage`; add matching v2 `permissions`. |
| `plugin.route_request_invalid` | Body/query/params did not match their TypeBox schema; check `part` in the error params. |
| `plugin.route_response_schema` | The handler returned a body that does not match `response`; align the object with `Notes` / `Note`. |
| `plugin.route_forbidden` | The caller lacks the route's `access` level; use an admin identity for admin routes. |
| `plugin.route_not_found` | The path/method in `ui.json` must match a registered route (params use `:id`). |
| `plugin.storage.invalid_key` | Keys must match `^[A-Za-z0-9][A-Za-z0-9._-]*$` and be ≤ 128 chars (`notes.items` is valid). |
| `plugin.storage.value_too_large` | Values are capped at 64 KiB; the recipe keeps only the last 50 notes. |
| Page renders but is empty | Check that the data source path is plugin-relative and returns the shape declared by `response`. |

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
- [Frontend (ui.json)](/plugins/ui) · [UI schema reference](/reference/ui/schema) · [HTTP routes](/plugins/http-routes) · [Host API](/plugins/host-api#hoststorage)
- [Cookbook index](/cookbook/)
