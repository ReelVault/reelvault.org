---
title: Cookbook — rooms / watch together
description: A room-backed watch-together plugin with membership-only realtime, chat, ready state and host-only playback control.
outline: [2, 3]
---

# Rooms / watch together

`host.realtime.rooms` is the room primitive for watch-together plugins. A room is plugin-owned, bounded, and expires when idle; durable state belongs in `host.storage`. Every message goes out on the **fixed** realtime event `plugin:<pluginId>:room` with the wire payload `{ roomId, type, data }`. There is no API for targeting a user outside the room's member list.

This recipe exposes user routes to create, join, leave, inspect, chat and mark ready, plus a host-only playback-control route that drives the host player from the frontend.

## `plugin.json`

```json
{
	"apiVersion": 2,
	"id": "org.example.watchtogether",
	"name": "Watch Together",
	"version": "1.0.0",
	"description": "Watch the same title together in a bounded room.",
	"entry": "./index.ts",
	"capabilities": ["realtimeRooms", "httpRoute", "storage", "notification", "eventHandler"],
	"permissions": [
		{ "name": "realtimeRooms", "reason": "Opens bounded rooms and sends { roomId, type, data } messages to members only." },
		{ "name": "httpRoute", "reason": "Serves the create, join, leave, state, chat, ready and control endpoints." },
		{ "name": "storage", "reason": "Stores the room host, title and per-member ready state." },
		{ "name": "notification", "reason": "Notifies the room host when somebody joins." },
		{ "name": "eventHandler", "reason": "Broadcasts playback session starts into rooms showing the same title." }
	],
	"isolation": "in-process",
	"minServerVersion": "1.4.0",
	"contributes": {
		"routes": [
			{ "method": "POST", "path": "/rooms", "access": "user" },
			{ "method": "POST", "path": "/rooms/:id/join", "access": "user" },
			{ "method": "POST", "path": "/rooms/:id/leave", "access": "user" },
			{ "method": "GET", "path": "/rooms/:id/state", "access": "user" },
			{ "method": "POST", "path": "/rooms/:id/chat", "access": "user" },
			{ "method": "POST", "path": "/rooms/:id/ready", "access": "user" },
			{ "method": "POST", "path": "/rooms/:id/control", "access": "user" }
		],
		"events": ["playback.session.started"],
		"ui": "./ui.json"
	}
}
```

## `index.ts`

```ts
import {
	definePlugin,
	fail,
	ok,
	readStored,
	route,
	t,
	updateStored,
} from "@reelvault/sdk/plugin";

const RoomId = t.String({ pattern: "^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$" });
const IdParams = t.Object({ id: RoomId });
const CreateBody = t.Object({
	roomId: RoomId,
	mediaFileId: t.String({ minLength: 1 }),
	maxMembers: t.Optional(t.Integer({ minimum: 1, maximum: 64 })),
});
const ChatBody = t.Object({ message: t.String({ minLength: 1, maxLength: 500 }) });
const ReadyBody = t.Object({ ready: t.Boolean() });
const ControlBody = t.Object({
	action: t.Union([t.Literal("play"), t.Literal("pause"), t.Literal("seek")]),
	position: t.Optional(t.Number({ minimum: 0 })),
});
const RoomState = t.Object({
	hostId: t.String(),
	mediaFileId: t.String(),
	ready: t.Record(t.String(), t.Boolean()),
});

export const stateKey = (roomId: string): string => `watch.room.${roomId}`;

export default definePlugin({
	async setup(host) {
		const state = (roomId: string) => readStored(host.storage, stateKey(roomId), RoomState);
		const roomFor = (roomId: string) => host.realtime.rooms.get(roomId);
		const isMember = (roomId: string, userId: string): boolean =>
			(roomFor(roomId)?.members().some((member) => member.userId === userId) ?? false);

		await host.routes.register(
			route({
				method: "POST",
				path: "/rooms",
				access: "user",
				body: CreateBody,
				handler: async ({ body, user }) => {
					host.realtime.rooms.open(body.roomId, {
						...(body.maxMembers === undefined ? {} : { maxMembers: body.maxMembers }),
						metadata: { mediaFileId: body.mediaFileId },
					});
					host.realtime.rooms.get(body.roomId)?.addMember({ userId: user.id, profileId: user.profileId });
					await updateStored(host.storage, stateKey(body.roomId), RoomState, () => ({
						hostId: user.id,
						mediaFileId: body.mediaFileId,
						ready: {},
					}));
					return ok({ roomId: body.roomId, hostId: user.id });
				},
			}),
		);

		await host.routes.register(
			route({
				method: "POST",
				path: "/rooms/:id/join",
				access: "user",
				params: IdParams,
				handler: async ({ params, user }) => {
					const current = await state(params.id);
					if (current === undefined) return fail(404, "watch.room_not_found");
					host.realtime.rooms.get(params.id)?.addMember({ userId: user.id, profileId: user.profileId });
					host.realtime.rooms.get(params.id)?.send("member.joined", { userId: user.id });
					if (user.id !== current.hostId) {
						await host.notifications.create({
							userId: current.hostId,
							type: "watch.join",
							title: "Someone joined your room",
							message: `${user.id} joined ${params.id}.`,
						});
					}
					return ok({ roomId: params.id, joined: true });
				},
			}),
		);

		await host.routes.register(
			route({
				method: "POST",
				path: "/rooms/:id/leave",
				access: "user",
				params: IdParams,
				handler: ({ params, user }) => {
					host.realtime.rooms.get(params.id)?.removeMember(user.id);
					host.realtime.rooms.get(params.id)?.send("member.left", { userId: user.id });
					return ok({ roomId: params.id, left: true });
				},
			}),
		);

		await host.routes.register(
			route({
				method: "GET",
				path: "/rooms/:id/state",
				access: "user",
				params: IdParams,
				handler: async ({ params }) => {
					const current = await state(params.id);
					if (current === undefined) return fail(404, "watch.room_not_found");
					const room = roomFor(params.id);
					return ok({
						roomId: params.id,
						hostId: current.hostId,
						mediaFileId: current.mediaFileId,
						ready: current.ready,
						members: room?.members().map((member) => ({ userId: member.userId, online: member.online })) ?? [],
					});
				},
			}),
		);

		await host.routes.register(
			route({
				method: "POST",
				path: "/rooms/:id/chat",
				access: "user",
				params: IdParams,
				body: ChatBody,
				handler: ({ params, body, user }) => {
					if (!isMember(params.id, user.id)) return fail(403, "watch.member_only");
					host.realtime.rooms.get(params.id)?.send("chat", { userId: user.id, message: body.message });
					return ok({ sent: true });
				},
			}),
		);

		await host.routes.register(
			route({
				method: "POST",
				path: "/rooms/:id/ready",
				access: "user",
				params: IdParams,
				body: ReadyBody,
				handler: async ({ params, body, user }) => {
					if (!isMember(params.id, user.id)) return fail(403, "watch.member_only");
					const next = await updateStored(host.storage, stateKey(params.id), RoomState, (current) =>
						current === undefined
							? { hostId: user.id, mediaFileId: "", ready: { [user.id]: body.ready } }
							: { ...current, ready: { ...current.ready, [user.id]: body.ready } },
					);
					host.realtime.rooms.get(params.id)?.send("ready", { userId: user.id, ready: body.ready });
					return ok({ ready: next.ready });
				},
			}),
		);

		await host.routes.register(
			route({
				method: "POST",
				path: "/rooms/:id/control",
				access: "user",
				params: IdParams,
				body: ControlBody,
				handler: async ({ params, body, user }) => {
					const current = await state(params.id);
					if (current === undefined) return fail(404, "watch.room_not_found");
					if (!isMember(params.id, user.id)) return fail(403, "watch.member_only");
					if (current.hostId !== user.id) return fail(403, "watch.host_only");
					host.realtime.rooms.get(params.id)?.send("control", {
						action: body.action,
						...(body.position === undefined ? {} : { position: body.position }),
					});
					return ok({ sent: true });
				},
			}),
		);

		host.events.on("playback.session.started", async ({ mediaFileId }) => {
			for (const room of host.realtime.rooms.list()) {
				const current = await state(room.id);
				if (current?.mediaFileId === mediaFileId) room.send("playback.started", { mediaFileId });
			}
		});
	},
});
```

Key points:

- `rooms.open(id)` is idempotent for the same options; opening an existing id with different options raises a conflict. `room.send(type, data)` emits `{ roomId, type, data }` on `plugin:<pluginId>:room` to **current members only**.
- Membership checks are the plugin's job: `chat`, `ready` and `control` refuse non-members; `control` additionally refuses non-hosts. The host does not infer ownership from the route's `user`.
- Room state (host, title, ready flags) is stored with `updateStored` under a validated key; room membership itself is host-managed and not persisted.

**Limits enforced by the host:** 64 rooms per plugin, 64 members per room, 32 KiB per message payload, 120 messages per minute per room, and a 12-hour idle TTL. Keep message data small and treat rooms as ephemeral.

## `ui.json`

```json
{
	"name": "Watch Together",
	"version": "1.0.0",
	"entry": "./dist/ui/index.js",
	"pages": [
		{ "id": "watch", "path": "watch", "name": "Watch together", "icon": "Users", "nav": "user", "tag": "rv-watch-together" }
	],
	"slots": {
		"player-footer": [
			{
				"label": "Watch together",
				"icon": "Users",
				"action": { "type": "page", "page": "watch", "params": { "roomId": "watch.1" } }
			}
		]
	}
}
```

## Frontend (`ui/index.ts`)

```ts
import { definePluginElement, mountShadow } from "@reelvault/sdk/ui";
import type { PluginRoomMessage } from "@reelvault/sdk/plugin";

function roomMessage(value: unknown): PluginRoomMessage | undefined {
	if (typeof value !== "object" || value === null) return undefined;
	const item = value as { roomId?: unknown; type?: unknown; data?: unknown };
	if (typeof item.roomId !== "string" || typeof item.type !== "string") return undefined;
	return { roomId: item.roomId, type: item.type, data: item.data };
}

function control(value: unknown): { action: "play" | "pause" | "seek"; position?: number } | undefined {
	if (typeof value !== "object" || value === null) return undefined;
	const item = value as { action?: unknown; position?: unknown };
	if (item.action !== "play" && item.action !== "pause" && item.action !== "seek") return undefined;
	return { action: item.action, ...(typeof item.position === "number" ? { position: item.position } : {}) };
}

definePluginElement("rv-watch-together", (element, host) => {
	const mount = mountShadow(element);
	const roomId = host.context.params.roomId ?? "";

	// Room messages arrive on one fixed event name, namespaced by plugin id.
	const off = host.onEvent(`plugin:${host.pluginId}:room`, (payload) => {
		const message = roomMessage(payload);
		if (message === undefined || message.roomId !== roomId) return;
		if (message.type !== "control") return;
		const command = control(message.data);
		if (command === undefined) return;
		if (command.action === "play") host.play();
		else if (command.action === "pause") host.pause();
		else if (command.position !== undefined) host.seek(command.position);
	});

	const button = document.createElement("button");
	button.textContent = "Sync playback";
	button.addEventListener("click", () => {
		const state = host.getPlayerState();
		void host.api.call(`/rooms/${roomId}/control`, {
			method: "POST",
			body: { action: state.paused === true ? "pause" : "play", position: state.currentTime },
		});
	});
	mount.append(button);

	return off;
});
```

`onEvent` returns an unsubscribe function returned as the element's teardown. `host.api.call` uses plugin-relative paths — the host prefixes `/v1/plugins/<pluginId>`. `getPlayerState()` is empty when no player is mounted, so guard before sending a control message in production UI.

## `index.test.ts`

```ts
import { describe, expect, test } from "bun:test";
import { readStored, t } from "@reelvault/sdk/plugin";
import { createPluginTestHost, readRouteStream } from "@reelvault/sdk/testing";
import plugin, { stateKey } from "./index";

const CAPABILITIES = ["realtimeRooms", "httpRoute", "storage", "notification", "eventHandler"] as const;
const HOST = { id: "host-1", role: "user", profileId: "p-host" } as const;
const GUEST = { id: "guest-1", role: "user", profileId: "p-guest" } as const;
const OUTSIDER = { id: "outsider", role: "user" } as const;
const RoomState = t.Object({
	hostId: t.String(),
	mediaFileId: t.String(),
	ready: t.Record(t.String(), t.Boolean()),
});

async function setup() {
	const host = createPluginTestHost({ declaredCapabilities: CAPABILITIES });
	await plugin.setup(host);
	return host;
}

type TestHost = Awaited<ReturnType<typeof setup>>;

async function openRoom(host: TestHost): Promise<void> {
	await host.callRoute("POST", "/rooms", { body: { roomId: "watch.1", mediaFileId: "md-1" }, user: HOST });
}

describe("watch together plugin", () => {
	test("create → join → chat sends one membership-only message", async () => {
		const host = await setup();
		await openRoom(host);
		await host.callRoute("POST", "/rooms/watch.1/join", { user: GUEST });
		const chat = await host.callRoute("POST", "/rooms/watch.1/chat", { body: { message: "hi" }, user: GUEST });
		expect(chat.status).toBe(200);

		const sent = host.realtimeRoomSends.at(-1);
		expect(sent?.type).toBe("plugin:test-plugin:room");
		expect(sent?.payload).toMatchObject({ roomId: "watch.1", type: "chat", data: { message: "hi" } });
		expect(sent?.targets).toEqual(["host-1", "guest-1"]);
		expect(host.createdNotifications.some((notification) => notification.userId === "host-1")).toBe(true);
	});

	test("outsiders cannot chat and only the host can control playback", async () => {
		const host = await setup();
		await openRoom(host);
		await host.callRoute("POST", "/rooms/watch.1/join", { user: GUEST });

		expect((await host.callRoute("POST", "/rooms/watch.1/chat", { body: { message: "hey" }, user: OUTSIDER })).body).toMatchObject({
			code: "watch.member_only",
		});
		expect((await host.callRoute("POST", "/rooms/watch.1/control", { body: { action: "play" }, user: GUEST })).body).toMatchObject({
			code: "watch.host_only",
		});
		await host.callRoute("POST", "/rooms/watch.1/control", { body: { action: "seek", position: 42 }, user: HOST });
		expect(host.realtimeRoomSends.at(-1)?.payload).toMatchObject({
			type: "control",
			data: { action: "seek", position: 42 },
		});
	});

	test("ready state is stored per member and room state is buffered", async () => {
		const host = await setup();
		await openRoom(host);
		await host.callRoute("POST", "/rooms/watch.1/join", { user: GUEST });
		await host.callRoute("POST", "/rooms/watch.1/ready", { body: { ready: true }, user: GUEST });
		expect(await readStored(host.storage, stateKey("watch.1"), RoomState)).toMatchObject({
			hostId: "host-1",
			ready: { "guest-1": true },
		});

		const state = await host.callRoute("GET", "/rooms/watch.1/state", { user: GUEST });
		expect(state.body).toMatchObject({ roomId: "watch.1", hostId: "host-1" });
		// A buffered response carries no stream; readRouteStream resolves to "".
		expect(await readRouteStream(state)).toBe("");
	});

	test("playback events reach rooms showing the same title", async () => {
		const host = await setup();
		await openRoom(host);
		await host.emit("playback.session.started", { sessionId: "s-1", mediaFileId: "md-1" });
		expect(host.realtimeRoomSends.at(-1)?.payload).toMatchObject({ type: "playback.started", data: { mediaFileId: "md-1" } });
	});
});
```

The test host exposes `rooms` on `host.realtime` and records every `send` in `realtimeRoomSends` with the exact `type` and target user ids. `readRouteStream` reads a streamed route response; buffered routes resolve to an empty string.

## Capabilities — exact list

| Capability | Why |
|---|---|
| `realtimeRooms` | `host.realtime.rooms.open/get/list` and every `PluginRoom` method. |
| `httpRoute` | All seven user routes. |
| `storage` | `readStored` / `updateStored` for host id and ready state. |
| `notification` | `host.notifications.create` to alert the host on joins. |
| `eventHandler` | `host.events.on("playback.session.started")` to sync rooms. |

No `eventHandler` is needed for room messages themselves — those use `realtimeRooms`. No public route is needed: every endpoint here is authenticated.

## Common error codes and fixes

| Code / symptom | Fix |
|---|---|
| `plugin.capability_undeclared` | Declare all five capabilities and matching v2 `permissions` reasons. |
| `plugin.room_id_required` | Pass a non-empty room id; the recipe validates the pattern in TypeBox. |
| `plugin.room.max_members_invalid` | `maxMembers` must be an integer between 1 and 64. |
| `plugin.room.options_conflict` / `plugin.room_options_conflict` | `open` is idempotent only with identical options; reuse the stored options or choose a new id. |
| `plugin.room.limit_reached` | At most 64 rooms per plugin; close idle rooms and rely on the 12 h TTL. |
| `plugin.room.member_limit` | At most 64 members per room. |
| `plugin.room.message_too_large` | Keep `data` under 32 KiB serialized. |
| `plugin.room.rate_limited` | At most 120 messages per minute per room; batch state changes. |
| `plugin.room_closed` / `plugin.room_not_found` | The room expired or was closed; recreate it and re-add members. |
| `watch.member_only` / `watch.host_only` | Plugin-side checks: join the room first; only the creator may control playback. |
| `plugin.storage.invalid_key` | Room ids are pattern-validated, so `watch.room.<id>` stays within the key rules. |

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
- [Jobs, events & hooks](/plugins/jobs-and-events#events) · [HTTP routes](/plugins/http-routes) · [Plugin UI kit](/sdk/ui) · [Testing host](/sdk/testing)
- [Cookbook index](/cookbook/)
