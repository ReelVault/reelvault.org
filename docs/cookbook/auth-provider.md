---
title: Cookbook — auth provider
description: The current authProviders.register contract — username/password authenticate returning an external identity.
outline: [2, 3]
---

# Auth provider

An auth provider lets users sign in with credentials held by an external system. The **current contract** is intentionally small: register `{ id, displayName, authenticate }`; `authenticate` receives `{ username, password }` and returns an external identity or `null`. The host maps that identity to a ReelVault user, applies account policy and issues the session. Plugins never mint tokens or write to auth tables.

Registration requires explicit administrator consent: declare `authProvider` and give it a `permissions` reason in a v2 manifest.

## `plugin.json`

```json
{
	"apiVersion": 2,
	"id": "org.example.demo-auth",
	"name": "Demo Auth",
	"version": "1.0.0",
	"description": "Username/password authentication against a demo directory.",
	"entry": "./index.ts",
	"capabilities": ["authProvider"],
	"permissions": [
		{ "name": "authProvider", "reason": "Registers an external username/password identity source that an administrator has approved." }
	],
	"isolation": "in-process",
	"minServerVersion": "1.4.0",
	"contributes": {
		"providers": [{ "id": "demo", "kind": "auth" }]
	}
}
```

## `index.ts`

```ts
import { definePlugin } from "@reelvault/sdk/plugin";

interface Account {
	password: string;
	identity: {
		externalId: string;
		username: string;
		displayName: string;
		email: string;
	};
}

const accounts: Readonly<Record<string, Account>> = {
	"ada@example.com": {
		password: "correct-horse",
		identity: {
			externalId: "demo:ada",
			username: "ada",
			displayName: "Ada Lovelace",
			email: "ada@example.com",
		},
	},
};

export default definePlugin({
	async setup(host) {
		// Optional slot: undefined when the capability was not granted.
		await host.authProviders?.register({
			id: "demo",
			displayName: "Demo account",
			async authenticate({ username, password }) {
				const account = accounts[username.trim().toLowerCase()];
				if (account === undefined || account.password !== password) return null;
				return { ...account.identity };
			},
		});
	},
});
```

`PluginAuthResult` is `{ externalId, username?, displayName?, email?, emailVerified? }`. `externalId` is the stable id in **your** namespace; the host maps it to a local user (matching by e-mail first, then a stored external-id mapping). Return `null` for bad credentials or unknown users.

### Verified e-mail **1.6**

`emailVerified` says whether your provider verified `email`. The host links a provider identity to an existing local account with the same address **only when it is `true`**. Otherwise the identity is never matched by address; it can still sign in through a mapping that was already stored. Set it only when your provider really verified the address:

```ts
return { externalId: `demo:${user.id}`, email: user.email, emailVerified: user.emailVerified === true };
```

### Role claims: `auth.pluginRoleClaims` **1.6**

A role claim from a plugin identity provider can promote an existing account to administrator only when the administrator turns on the server setting `auth.pluginRoleClaims`. It is off by default; while it is off, claims never change an account's role. When it is on, an `admin` claim promotes the matched account, and a plugin can never demote one. Installs that relied on a claim promoting administrators must turn the setting on. Never log the password, and keep `authenticate` fast — the host calls it under a 5 s deadline and treats failures/timeouts as a non-match.

## `index.test.ts`

```ts
import { describe, expect, test } from "bun:test";
import type { ReelVaultPlugin } from "@reelvault/sdk/plugin";
import { createPluginTestHost } from "@reelvault/sdk/testing";
import plugin from "./index";

const underTest: ReelVaultPlugin = plugin;

describe("demo auth provider", () => {
	test("registers one provider when the capability is declared", async () => {
		const host = createPluginTestHost({ declaredCapabilities: ["authProvider"] });
		await underTest.setup(host);
		expect(host.registeredAuthProviders.map((provider) => provider.id)).toEqual(["demo"]);
	});

	test("returns an external identity for valid credentials", async () => {
		const host = createPluginTestHost({ declaredCapabilities: ["authProvider"] });
		await underTest.setup(host);
		const provider = host.registeredAuthProviders[0];
		if (provider === undefined) throw new Error("Auth provider was not registered");

		expect(await provider.authenticate({ username: "ada@example.com", password: "correct-horse" })).toEqual({
			externalId: "demo:ada",
			username: "ada",
			displayName: "Ada Lovelace",
			email: "ada@example.com",
		});
		expect(await provider.authenticate({ username: "ada@example.com", password: "wrong" })).toBeNull();
		expect(await provider.authenticate({ username: "nobody@example.com", password: "anything" })).toBeNull();
	});

	test("the optional slot is absent without the capability", async () => {
		const host = createPluginTestHost({ declaredCapabilities: [] });
		await underTest.setup(host);
		expect(host.registeredAuthProviders).toHaveLength(0);
	});
});
```

## Capabilities — exact list

| Capability | Why |
|---|---|
| `authProvider` | `host.authProviders.register`; the host exposes the slot only after administrator consent. |

`httpFetch` is **not** needed for this in-memory example. If your `authenticate` calls an external API, add `httpFetch` and use `host.http.fetch` (or a config-secret-backed client) — declare both capabilities and reasons.

## Not available yet

The SDK does **not** define redirect/OIDC or authorization-code flows, device-code flows, claims/role/group mapping, SCIM-style provisioning, or a plugin-driven MFA handoff. These are platform follow-ups; do not invent signatures for them. Only the `{ username, password } → PluginAuthResult | null` contract above is supported today, and the host owns session issuance and account policy.

## Common error codes and fixes

| Code / symptom | Fix |
|---|---|
| `plugin.capability_undeclared` | Declare `authProvider` (plus `permissions` reason); the server also requires consent before enabling. |
| `plugin.auth_provider_id_invalid` | `id` must match `^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$` and be non-empty. |
| `plugin.auth_provider_name_invalid` | `displayName` must be a non-empty string of at most 200 characters. |
| `plugin.auth_provider_authenticate_invalid` | `authenticate` must be a function. |
| `plugin.auth_provider_duplicate` | Provider ids are global; pick a namespaced `id`. |
| `auth.plugin_provider_unknown` | The provider id is not registered, or its plugin is disabled. |
| `auth.invalid_credentials` | `authenticate` returned `null`; check the credential lookup. |
| `auth.plugin_user_unknown` | The identity is valid but has no local user or stored mapping — configure email/mapping. |
| `auth.user_banned` / `auth.two_factor_required` | Host policy blocked the login; the plugin cannot override it. |
| `host.authProviders` is `undefined` | Capability not granted or test host built without `authProvider`; use `?.register`. |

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
- [Manifest & capabilities](/plugins/manifest) · [Access control](/plugins/access-control) · [Host API](/plugins/host-api)
- [Cookbook index](/cookbook/)
