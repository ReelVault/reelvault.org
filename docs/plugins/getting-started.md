---
title: Getting started
description: Your first ReelVault plugin — anatomy, minimal example and the development loop.
outline: [2, 3]
---

# Plugins — getting started

A ReelVault plugin is a directory under `$ROOT_DIR/plugins/` with a `plugin.json` manifest and a TypeScript entry. Plugins run **in the server process**, with the same access to the machine the server has, so they can add backend behavior (providers, jobs, routes, events) and frontend surfaces (pages, dialogs, tabs, UI slots) without any change to the host. Installing and enabling a plugin is an administrator action — that is the trust boundary.

## Anatomy

```
plugins/org.example.hello/
├── plugin.json     # manifest — read before your code is imported
├── index.ts        # entry — default-exports a definePlugin(...) object
├── config.ts       # optional — the plugin's typed configuration
├── ui.json         # optional — frontend contributions
├── ui/             # optional — frontend sources, built to ui/dist
└── catalog.json    # optional — category/homepage/changelog for catalogs
```

## The minimal plugin

Start from the standalone [`plugin-template`](https://github.com/ReelVault/plugin-template). For a v2 plugin, set `apiVersion: 2`, add a `permissions` entry with a reason for every capability, and set `minServerVersion` to the oldest server release your code supports. A v1 plugin omits those fields.

`plugin.json` (v2):

```json
{
	"apiVersion": 2,
	"id": "org.example.hello",
	"name": "Hello",
	"version": "1.0.0",
	"entry": "./index.ts",
	"capabilities": ["httpRoute"],
	"permissions": [
		{ "name": "httpRoute", "reason": "Serve the plugin's greeting endpoint" }
	],
	"minServerVersion": "1.4.0"
}
```

`minServerVersion` stops older servers from installing the plugin (`plugin.server_too_old`); see [Manifest & capabilities](/plugins/manifest) for the rest of the v2 fields and the separate catalog `apiVersion`.

```ts
// index.ts
import { definePlugin, ok, route, t } from "@reelvault/sdk/plugin";

export default definePlugin({
	async setup(host) {
		// Backend: an HTTP route → /v1/plugins/org.example.hello/greet?name=X
		await host.routes.register(
			route({
				method: "GET",
				path: "/greet",
				query: t.Object({ name: t.Optional(t.String()) }),
				handler: ({ query }) => ok({ message: `Hello, ${query.name ?? "world"}!` }),
			}),
		);

		host.logger.info("Hello plugin ready");
	},
});
```

That is a working backend plugin. Declare what you use — `capabilities` are verified at runtime, and using an undeclared capability aborts loading immediately (see [Manifest & capabilities](/plugins/manifest)). In v2 the matching `permissions` entry is also required. Need settings? Add a `config.ts` with `defineConfig` and use `definePlugin(config, { setup })` — see [Configuration](/plugins/config).

## Lifecycle

```ts
export default definePlugin({
	async setup(host) { /* register everything — called on load */ },
	async onEnable() { /* enabled (manually or after load) */ },
	async onDisable() { /* disabled — stop work, keep registrations intact */ },
	async onUnload()  { /* about to be swapped/removed — final cleanup */ },
});
```

With configuration, the config definition comes first: `definePlugin(config, { setup(host) { … } })`. Both `definePlugin` forms are identity helpers — they exist for typing and autocomplete only.

## Frontend contributions (optional)

Add a `ui.json` and the **generic host website** renders your surfaces — pages at `/plugins/<id>/page/<path>`, dialogs, tabs on host screens, and inline slots like the player footer:

`ui.json` (declarative schema, no frontend build needed):

```json
{
	"name": "Hello",
	"version": "1.0.0",
	"pages": [
		{
			"id": "greet",
			"path": "greet",
			"name": "Greet",
			"icon": "Sparkles",
			"nav": "user",
			"schema": { "body": [{ "type": "text", "text": "Hello from the Hello plugin." }] }
		}
	],
	"slots": {
		"player-footer": [
			{ "label": "Greet", "icon": "Sparkles", "priority": 20, "action": { "type": "page", "page": "greet" } }
		]
	}
}
```

Surfaces render either as **declarative schemas** (data — recommended, matches the app's look, cannot execute code) or **custom elements** (your own ESM bundle, for UI the schema cannot express). Both are covered in [Frontend (ui.json)](/plugins/ui); the client-side helpers live in [`@reelvault/sdk/ui`](/sdk/ui).

### Schema-only plugin

When the host can render everything from data, you do not ship a frontend bundle. Starting from the [plugin template](https://github.com/ReelVault/plugin-template#readme):

- Delete `ui/src/` and the custom-element build — no UI `entry` or surface `tag` is needed.
- Keep `ui/schema.ts`; `bun run build` compiles it to `ui/dist/schema.json` (staged in the package as `dist/ui/schema.json`).
- Point the surface in `ui.json` at that file with `schemaRef` instead of an inline `schema`, for example:

```json
{
	"name": "Hello",
	"version": "1.0.0",
	"pages": [
		{
			"id": "greet",
			"path": "greet",
			"name": "Greet",
			"icon": "Sparkles",
			"nav": "user",
			"schemaRef": "./dist/ui/schema.json"
		}
	]
}
```

Then run `bun run check`, `bun run test` and `bun run build`. Reload the server only after the build, so `schemaRef` points at a file that exists. See the [template README](https://github.com/ReelVault/plugin-template#readme) for the full layout and dev loop.

## Development loop

1. Fork the standalone [`plugin-template`](https://github.com/ReelVault/plugin-template) repo (backend + UI) — one repo per plugin, catalog optional.
2. Work directly in your server's `ROOT_DIR/plugins/<your-id>/` — plugins load at boot.
3. Apply changes with `POST /v1/admin/plugins/reload` (admin auth) — or restart the dev server.
4. Verify the plugin in **Admin → Plugins**: it should load without capability errors, and its registrations should appear on the settings page.

```bash
# inside the plugin repo
bun run check        # template preflight: manifest format, versions, forbidden APIs
bun run test         # unit tests against the in-memory testing host
bun run build        # bundle the entry (and the UI, when present)
```

`bun run check` is **preflight only**: it checks local manifest/version consistency and flags forbidden APIs, but it is not the full manifest validator and does not enforce server-side quotas or consent. The full checker (`check-plugin`) runs from the [plugins workspace](https://github.com/ReelVault/plugins) (and in CI) with `bun scripts/check-plugin.ts --dir <dir>`; it validates capabilities against `host.*` calls, forbidden APIs, the deep UI schema, manifest fields and tests. Run it before publishing a catalog release.

Unit-test the backend against the in-memory [testing host](/sdk/testing): it records routes, jobs, notifications and other registrations without a server, database or filesystem. To check the event and hook paths, drive them with `host.emit(...)` and `host.runBefore...(...)`.

For a catalog of plugins:

```bash
# inside the plugins repo
bun run build-catalog   # builds every plugin + UI, packs zips, writes dist/reelvault-catalog.json
```

## Where to go next

- [Plugin cookbook](/cookbook/) — complete, copy-pasteable plugins for each common task.
- [Cookbook: rooms / watch together](/cookbook/rooms-watch-together) — membership-only realtime with `host.realtime.rooms`.
- [Cookbook: public webhooks & SSE](/cookbook/public-webhooks-sse) — signed public routes and authenticated streams.
- [Manifest & capabilities](/plugins/manifest) — declare what your plugin is and uses.
- [Host API](/plugins/host-api) — everything `host.*` can do.
- [Metadata & subtitle providers](/plugins/providers) — the most common plugin kind.
- [Jobs, events & hooks](/plugins/jobs-and-events) — background work and reacting to the server.
- [Publishing & catalogs](/plugins/publishing) — ship it to users.
