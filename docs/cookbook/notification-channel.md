---
title: Cookbook — notification channel
description: An external notification delivery channel with its own timeout, retry and delivery log.
outline: [2, 3]
---

# Notification channel

A notification channel forwards every outgoing notification to an external system (webhook, chat, pager). Registration is synchronous; `deliver(notification)` is called by the host for each notification, in parallel with other channels.

The host **time-boxes** each delivery (server setting `plugins.notifications.channelDeliveryTimeoutMs`, default 15 s), isolates failures, rate-limits per channel, and does **not** retry on your behalf. Retry and the delivery log therefore live inside the channel.

## `plugin.json`

```json
{
	"apiVersion": 2,
	"id": "org.example.webhook",
	"name": "Webhook Channel",
	"version": "1.0.0",
	"description": "Delivers notifications to an external webhook.",
	"entry": "./index.ts",
	"capabilities": ["notificationChannel", "httpFetch", "storage"],
	"permissions": [
		{ "name": "notificationChannel", "reason": "Registers the external delivery channel." },
		{ "name": "httpFetch", "reason": "Posts notifications to the configured webhook." },
		{ "name": "storage", "reason": "Keeps a bounded delivery log for diagnostics." }
	],
	"isolation": "in-process",
	"minServerVersion": "1.4.0",
	"hosts": ["hooks.example.org"],
	"contributes": {
		"providers": [{ "id": "webhook", "kind": "notification" }]
	}
}
```

## `index.ts`

```ts
import { defineConfig, definePlugin, field, readStored, t, updateStored } from "@reelvault/sdk/plugin";

const config = defineConfig({
	endpoint: field.string({ label: "Webhook URL", required: true, default: "" }),
	timeoutMs: field.number({ label: "Timeout (ms)", default: 2_000, min: 100, max: 30_000 }),
	retries: field.number({ label: "Retries", default: 2, min: 0, max: 5 }),
});

export const LOG_KEY = "channel.delivery_log";
export const Log = t.Object({
	entries: t.Array(
		t.Object({
			id: t.String(),
			title: t.String(),
			attempts: t.Integer({ minimum: 1 }),
			ok: t.Boolean(),
			at: t.String(),
		}),
	),
});

export default definePlugin(config, {
	async setup(host) {
		host.notificationChannels.register({
			id: "webhook",
			async deliver(notification) {
				let attempts = 0;
				let delivered = false;

				for (let attempt = 1; attempt <= host.config.retries + 1; attempt += 1) {
					attempts = attempt;
					try {
						const response = await host.http.fetch(host.config.endpoint, {
							method: "POST",
							headers: { "content-type": "application/json" },
							body: JSON.stringify({
								id: notification.id,
								title: notification.title,
								message: notification.message,
							}),
							signal: AbortSignal.timeout(host.config.timeoutMs),
						});
						if (response.ok) {
							delivered = true;
							break;
						}
					} catch {
						// A fresh attempt gets a fresh request and timeout.
					}
				}

				try {
					await updateStored(host.storage, LOG_KEY, Log, (current) => ({
						entries: [
							...(current?.entries ?? []),
							{
								id: notification.id,
								title: notification.title,
								attempts,
								ok: delivered,
								at: new Date().toISOString(),
							},
						].slice(-50),
					}));
				} catch (error) {
					host.logger.warn("Delivery log write failed", {
						error: error instanceof Error ? error.message : String(error),
					});
				}

				if (!delivered) throw new Error(`Webhook delivery failed after ${attempts} attempts`);
			},
		});
	},
});
```

`register` returns `void` (not a promise). Keep your own timeout below the host's delivery budget so the last retry still finishes, and keep the log bounded — plugin storage values are capped at 64 KiB. The host may also deliver a `notification_digest` when per-channel hourly limits suppressed earlier notifications; do not assume every title is one of your own event types.

## `index.test.ts`

```ts
import { describe, expect, test } from "bun:test";
import { type ReelVaultPlugin, readStored } from "@reelvault/sdk/plugin";
import { createPluginTestHost } from "@reelvault/sdk/testing";
import plugin, { LOG_KEY, Log } from "./index";

const CAPABILITIES = ["notificationChannel", "httpFetch", "storage"] as const;
// Configured plugins type `host.config` precisely; the test host is generic.
const underTest: ReelVaultPlugin = plugin;

async function setup() {
	const host = createPluginTestHost({
		declaredCapabilities: CAPABILITIES,
		endpoint: "https://hooks.example.org/notify",
		timeoutMs: 100,
		retries: 1,
	});
	await underTest.setup(host);
	return host;
}

const notification = {
	id: "n-1",
	userId: "u-1",
	type: "demo",
	title: "Hello",
	message: "World",
};

describe("webhook channel", () => {
	test("registers one channel", async () => {
		const host = await setup();
		expect(host.registeredChannels.map((channel) => channel.id)).toEqual(["webhook"]);
	});

	test("retries a failed delivery and logs the successful attempt", async () => {
		const host = await setup();
		let calls = 0;
		host.http.fetch = async () => {
			calls += 1;
			return new Response(calls === 1 ? "failed" : "ok", { status: calls === 1 ? 500 : 200 });
		};

		await host.deliverToChannels(notification);
		expect(calls).toBe(2);
		expect(await readStored(host.storage, LOG_KEY, Log)).toMatchObject({
			entries: [{ id: "n-1", attempts: 2, ok: true }],
		});
	});

	test("throws after the retry budget is exhausted", async () => {
		const host = await setup();
		host.http.fetch = async () => new Response("failed", { status: 503 });

		await expect(host.deliverToChannels(notification)).rejects.toThrow("Webhook delivery failed after 2 attempts");
		expect(await readStored(host.storage, LOG_KEY, Log)).toMatchObject({
			entries: [{ id: "n-1", attempts: 2, ok: false }],
		});
	});
});
```

`deliverToChannels` is a test driver that dispatches to every registered channel; production fans out from the notifications service using the same `OutgoingNotification` shape.

## Capabilities — exact list

| Capability | Why |
|---|---|
| `notificationChannel` | `host.notificationChannels.register` (synchronous registration). |
| `httpFetch` | `host.http.fetch` performs the outbound POST through the SSRF-guarded client. |
| `storage` | `updateStored` maintains the bounded delivery log. |

`notification` is **not** needed: that capability is for sending notifications via `host.notifications.create`, not for delivering them as a channel.

## Common error codes and fixes

| Code / symptom | Fix |
|---|---|
| `plugin.capability_undeclared` | Declare all three capabilities and their v2 `permissions` reasons. |
| `plugin.notification_channel.duplicate` | Channel ids are unique per plugin; use a different `id` or register once during `setup`. |
| Delivery times out | Keep `timeoutMs` × (`retries` + 1) below `plugins.notifications.channelDeliveryTimeoutMs` (default 15 s). |
| `notifications.channel.rate_limited` | Per-channel hourly limit configured by `notifications.channelLimitPerHour`; the host drops excess deliveries. |
| `notification.channel.digest` | A digest arrived instead of an individual notification; handle `type === "notification_digest"`. |
| `plugin.storage.value_too_large` | Trim the log to fewer entries (this recipe keeps 50). |
| `plugin.storage.invalid_key` | Use a key matching `^[A-Za-z0-9][A-Za-z0-9._-]*$`. |
| `401` / `403` / blocked host | Check the configured secret and that the destination is in `hosts` and allowed by `plugins.http.allowedDomains`. |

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
- [Jobs, events & hooks](/plugins/jobs-and-events#notifications) · [Host API](/plugins/host-api) · [Testing host](/sdk/testing)
- [Cookbook index](/cookbook/)
