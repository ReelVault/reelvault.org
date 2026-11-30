---
title: Cookbook — public webhooks & SSE
description: An HMAC-verified public webhook route and an authenticated SSE route, with the exact request bytes and stream helpers.
outline: [2, 3]
---

# Public webhooks & SSE

`httpPublicRoute` is a **separate** capability from `httpRoute`: registering an unauthenticated endpoint must be explicit. Public handlers never see a session — they receive `isPublic: true` and `user: { id: "", role: "public" }` even when a cookie is attached. Any body you accept must be verified yourself.

This recipe shows two routes in one plugin:

- `POST /webhook` — public, HMAC-SHA256 verified over the exact `rawBody`, with replay protection and plugin-side body/rate caps.
- `GET /events` — authenticated, returns `sse()`; `GET /status` is a normal buffered route for `host.api.call`.

## `plugin.json`

```json
{
	"apiVersion": 2,
	"id": "org.example.hooks",
	"name": "Hooks",
	"version": "1.0.0",
	"description": "Signed inbound webhooks and an authenticated event stream.",
	"entry": "./index.ts",
	"capabilities": ["httpPublicRoute", "httpRoute"],
	"permissions": [
		{ "name": "httpPublicRoute", "reason": "Accepts signed webhook deliveries from an external service without a ReelVault session." },
		{ "name": "httpRoute", "reason": "Serves the authenticated status and SSE event endpoints." }
	],
	"isolation": "in-process",
	"minServerVersion": "1.4.0",
	"hosts": ["hooks.example.org"],
	"contributes": {
		"routes": [
			{ "method": "POST", "path": "/webhook", "access": "public" },
			{ "method": "GET", "path": "/status", "access": "user" },
			{ "method": "GET", "path": "/events", "access": "user" }
		]
	}
}
```

## `index.ts`

```ts
import {
	createWebhookVerifier,
	defineConfig,
	definePlugin,
	fail,
	field,
	ok,
	route,
	sse,
} from "@reelvault/sdk/plugin";

const config = defineConfig({
	secret: field.secret({ label: "Webhook secret", required: true, default: "" }),
});

const MAX_WEBHOOK_BYTES = 64 * 1024;
const MAX_PER_MINUTE = 30;
const RATE_WINDOW_MS = 60_000;
const MAX_RATE_KEYS = 64;

interface Window {
	start: number;
	count: number;
}

const windows = new Map<string, Window>();

function allow(source: string, now = Date.now()): boolean {
	const current = windows.get(source);
	if (current === undefined && windows.size >= MAX_RATE_KEYS) return false;
	if (current === undefined || now - current.start >= RATE_WINDOW_MS) {
		windows.set(source, { start: now, count: 1 });
		return true;
	}
	if (current.count >= MAX_PER_MINUTE) return false;
	current.count += 1;
	return true;
}

async function* events(): AsyncIterable<unknown> {
	for (let index = 0; index < 3; index += 1) {
		yield { index, at: new Date().toISOString() };
	}
}

export default definePlugin(config, {
	async setup(host) {
		// The verifier owns the timestamp window and a bounded replay cache.
		const verifier = createWebhookVerifier({ secret: host.config.secret });

		await host.routes.register(
			route({
				method: "POST",
				path: "/webhook",
				access: "public",
				handler: async ({ rawBody, headers, body }) => {
					if (rawBody === undefined) return fail(400, "webhook.raw_body_required");
					if (rawBody.byteLength > MAX_WEBHOOK_BYTES) {
						return fail(413, "webhook.body_too_large", { limit: MAX_WEBHOOK_BYTES });
					}
					const source = headers?.["x-forwarded-for"] ?? "unknown";
					if (!allow(source)) return fail(429, "webhook.rate_limited");

					const verified = await verifier.verify({ headers: headers ?? {}, body: rawBody });
					if (!verified.ok) return fail(401, `webhook.${verified.code}`);

					// Only now is the payload safe to use.
					return ok({ accepted: true, timestamp: verified.timestamp, payload: body ?? null });
				},
			}),
		);

		await host.routes.register(
			route({
				method: "GET",
				path: "/status",
				access: "user",
				handler: () => ok({ ok: true }),
			}),
		);

		await host.routes.register(
			route({
				method: "GET",
				path: "/events",
				access: "user",
				handler: () => sse(events()),
			}),
		);
	},
});
```

Notes:

- `rawBody` is the **exact** request bytes captured before JSON parsing; hashing parsed JSON would break signatures. Header names are matched case-insensitively by the verifier, which accepts `sha256=`-prefixed hex or base64 signatures on `x-webhook-signature` and Unix seconds on `x-webhook-timestamp`.
- `createWebhookVerifier` is a pure SDK helper, not a host capability. Its replay cache is bounded (`WEBHOOK_REPLAY_CACHE_LIMIT`, default 2048 accepted signatures) and in memory — a process restart clears it; keep the verifier instance in `setup()` so the cache survives requests.
- `sse(events)` writes each yielded value as `data: <json>\n\n` and sets `content-type: text/event-stream`. Streams are forwarded unbuffered. Keep generators finite or cancel-aware; the host bounds total stream time.

**Rate and body caps:** the recipe enforces its own 64 KiB body limit and 30 requests/minute per `x-forwarded-for` value (bounded to 64 keys). Current server route defaults also cap captured request bodies at 1 MiB, route handlers at 30 s and streams at 60 s, with a 300/minute per-plugin route rate limit. Those are core defaults, not public-route-specific quotas — do not rely on them instead of your own checks. `x-forwarded-for` is only trustworthy behind a proxy that sets it.

## Frontend consumption (`ui/index.ts`)

```ts
import { definePluginElement } from "@reelvault/sdk/ui";

definePluginElement("rv-hook-stream", (_element, host) => {
	const controller = new AbortController();

	void (async () => {
		try {
			// Buffered JSON routes go through the host bridge.
			const status = await host.api.call<{ ok: boolean }>("/status");
			host.toast("info", status.ok ? "Connected" : "Offline");

			// host.api.call() buffers a JSON response; an SSE stream must be
			// opened with fetch against the same-origin API base from context.
			const response = await globalThis.fetch(`${host.context.apiBaseUrl}/v1/plugins/${host.pluginId}/events`, {
				credentials: "include",
				signal: controller.signal,
			});
			if (response.body === null) return;
			const reader = response.body.getReader();
			const decoder = new TextDecoder();
			for (;;) {
				const { done, value } = await reader.read();
				if (done) break;
				for (const line of decoder.decode(value, { stream: true }).split("\n")) {
					if (line.startsWith("data: ")) host.toast("info", line.slice(6));
				}
			}
		} catch (error) {
			if (!controller.signal.aborted) host.toast("error", error instanceof Error ? error.message : String(error));
		}
	})();

	return () => controller.abort();
});
```

Declare that element with an `entry` in `ui.json` (see [Frontend (ui.json)](/plugins/ui)). `/events` is authenticated, so the browser sends its credentials; the plugin code never handles the cookie or token. This is **browser** code, so it uses the browser's `globalThis.fetch` rather than the backend `host.http.fetch`; `host.api.call` only returns buffered JSON.

## `index.test.ts`

```ts
import { describe, expect, test } from "bun:test";
import type { ReelVaultPlugin } from "@reelvault/sdk/plugin";
import { createPluginTestHost, readRouteStream } from "@reelvault/sdk/testing";
import plugin from "./index";

const CAPABILITIES = ["httpPublicRoute", "httpRoute"] as const;
const SECRET = "s3cr3t";
const USER = { id: "user-1", role: "user" } as const;
const underTest: ReelVaultPlugin = plugin;

async function setup() {
	const host = createPluginTestHost({ declaredCapabilities: CAPABILITIES, secret: SECRET });
	await underTest.setup(host);
	return host;
}

async function signedHeaders(body: string, timestamp = Math.floor(Date.now() / 1000)): Promise<Record<string, string>> {
	const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
	const digest = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body)));
	const hex = [...digest].map((byte) => byte.toString(16).padStart(2, "0")).join("");
	return { "x-webhook-timestamp": String(timestamp), "x-webhook-signature": `sha256=${hex}` };
}

describe("public webhooks and SSE", () => {
	test("accepts a signed delivery and refuses a replay", async () => {
		const host = await setup();
		const body = JSON.stringify({ event: "ping" });
		const rawBody = new TextEncoder().encode(body);
		const payload: unknown = JSON.parse(body);
		const headers = await signedHeaders(body);

		const first = await host.callRoute("POST", "/webhook", { rawBody, body: payload, headers });
		expect(first.body).toMatchObject({ accepted: true });
		expect((first.body as { timestamp?: unknown }).timestamp).toBe(Number(headers["x-webhook-timestamp"]));

		const replay = await host.callRoute("POST", "/webhook", { rawBody, body: payload, headers });
		expect(replay.body).toMatchObject({ code: "webhook.replay_detected" });
	});

	test("missing signature and oversized bodies are refused", async () => {
		const host = await setup();
		const rawBody = new TextEncoder().encode("{}");
		const missing = await host.callRoute("POST", "/webhook", {
			rawBody,
			headers: { "x-webhook-timestamp": String(Math.floor(Date.now() / 1000)) },
		});
		expect(missing.body).toMatchObject({ code: "webhook.missing_signature" });

		const large = await host.callRoute("POST", "/webhook", {
			rawBody: new Uint8Array(64 * 1024 + 1),
			headers: await signedHeaders("{}"),
		});
		expect(large.body).toMatchObject({ code: "webhook.body_too_large" });
	});

	test("public routes see no caller identity; SSE and status need a session", async () => {
		const host = await setup();
		const status = await host.callRoute("GET", "/status", { user: USER });
		expect(status.body).toMatchObject({ ok: true });

		const events = await host.callRoute("GET", "/events", { user: USER });
		expect(events.headers["content-type"]).toBe("text/event-stream");
		const text = await readRouteStream(events);
		expect(text).toContain('data: {"index":0');
		expect(text.match(/^data: /gm)?.length).toBe(3);

		await expect(host.callRoute("GET", "/events", { user: { id: "", role: "public" } })).rejects.toMatchObject({
			code: "plugin.route_forbidden",
		});
	});
});
```

`callRoute` supplies the same `rawBody`, header and `isPublic` shapes as production, and `readRouteStream` consumes the SSE response without buffering it first.

## Capabilities — exact list

| Capability | Why |
|---|---|
| `httpPublicRoute` | `POST /webhook` has `access: "public"`; this must be declared separately from `httpRoute`. |
| `httpRoute` | `GET /status` and `GET /events` are authenticated user routes. |

The verifier is a pure SDK helper — it needs no capability. `storage` is not needed because the replay cache lives on the verifier instance.

## Security warnings

- **Public means no caller.** `isPublic` is true and the handler receives `{ id: "", role: "public" }`; authorization headers, cookies and API keys are stripped before the request reaches your handler. Never derive identity from them.
- **Require a signature.** Verify HMAC over `rawBody` *before* using the payload. Return a failure for missing, stale, future, malformed, mismatched or replayed signatures; accept only the secret from configuration.
- **Declare the capability explicitly.** `httpPublicRoute` is separate from `httpRoute`; the v2 `permissions` reason is part of manifest validation. Capabilities are shown to administrators at install time — confirm your deployment grants this one before relying on the endpoint.
- **Keep streams authenticated.** Private pushes belong on an authenticated SSE route, a notification, or a room message; an unauthenticated stream is a data leak.
- Do not log secrets, signatures or full payloads; log the verification code instead.

## Common error codes and fixes

| Code / symptom | Fix |
|---|---|
| `plugin.capability_undeclared` | Declare `httpPublicRoute` for the public route and `httpRoute` for the authenticated ones. |
| `plugin.route_conflict` | Two routes with the same method and path shape cannot coexist in one plugin. |
| `plugin.route_request_invalid` | Body/query/params did not match a TypeBox schema. |
| `plugin.route_response_invalid` | Return a response object (`ok`/`fail`/`sse`). |
| `plugin.route_forbidden` | The caller lacks the route's access level; add a session for `/events`. |
| `webhook.raw_body_required` | Send the raw request bytes; do not reduce webhooks to parsed JSON only. |
| `webhook.body_too_large` | Raise neither the SDK nor core cap — reject before hashing; split large deliveries. |
| `webhook.rate_limited` | Back off the sender; the key is the (proxy-set) `x-forwarded-for` value. |
| `webhook.missing_timestamp` / `webhook.invalid_timestamp` / `webhook.stale_timestamp` / `webhook.future_timestamp` | Sign and send current Unix seconds in `x-webhook-timestamp`. |
| `webhook.missing_signature` / `webhook.invalid_signature` / `webhook.signature_mismatch` | Send `sha256=<hex>` HMAC over the exact raw body with the configured secret. |
| `webhook.replay_detected` | The same signed body/timestamp was already accepted by this verifier instance. |
| `plugin.timeout` | Handlers are time-boxed; keep verification and parsing short and stream via `sse()`. |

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
- [HTTP routes](/plugins/http-routes) · [Manifest & capabilities](/plugins/manifest) · [Frontend (ui.json)](/plugins/ui) · [Testing host](/sdk/testing)
- [Cookbook index](/cookbook/)
