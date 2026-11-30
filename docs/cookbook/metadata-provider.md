---
title: Cookbook — metadata provider
description: A minimal MetadataProvider with a secret config field and guarded HTTP through the provider context.
outline: [2, 3]
---

# Metadata provider

A metadata provider publishes titles to the server. It receives an **SSRF-guarded** `fetch`, the plugin's parsed config, and a provider-scoped logger in `initialize(context)` — it never touches global `fetch` or the host directly.

This recipe registers one provider that searches a JSON API and returns detail records. `getSeasonDetails` and `getEpisodeDetails` are required members of the contract, so they are implemented (returning `null`) rather than omitted.

## `plugin.json`

```json
{
	"apiVersion": 2,
	"id": "org.example.demo-metadata",
	"name": "Demo Metadata",
	"version": "1.0.0",
	"description": "A minimal metadata provider example.",
	"entry": "./index.ts",
	"capabilities": ["metadataProvider"],
	"permissions": [
		{ "name": "metadataProvider", "reason": "Registers the demo title provider with the server." }
	],
	"isolation": "in-process",
	"minServerVersion": "1.4.0",
	"hosts": ["api.example.org"],
	"contributes": {
		"providers": [{ "id": "demo", "kind": "metadata" }]
	}
}
```

## `index.ts`

```ts
import type { CatalogMediaType, Logger } from "@reelvault/sdk/common";
import {
	defineConfig,
	definePlugin,
	field,
	type MetadataProvider,
	type MetadataProviderContext,
	type PluginFetch,
	type ProviderMetadataResult,
	type ProviderRequestHints,
	type ProviderSearchResult,
} from "@reelvault/sdk/plugin";

const config = defineConfig({
	apiKey: field.secret({ label: "API key", required: true, default: "" }),
	language: field.string({ label: "Language", default: "en-US" }),
});

interface ApiItem {
	id: string;
	title: string;
	release_date?: string;
	overview?: string;
}

function asItems(value: unknown): ApiItem[] {
	if (typeof value !== "object" || value === null || !("results" in value)) return [];
	const results: unknown = (value as { results: unknown }).results;
	if (!Array.isArray(results)) return [];

	return results.flatMap((entry): ApiItem[] => {
		if (typeof entry !== "object" || entry === null) return [];
		const item = entry as { id?: unknown; title?: unknown; release_date?: unknown; overview?: unknown };
		if (typeof item.id !== "string" || typeof item.title !== "string") return [];
		return [
			{
				id: item.id,
				title: item.title,
				...(typeof item.release_date === "string" ? { release_date: item.release_date } : {}),
				...(typeof item.overview === "string" ? { overview: item.overview } : {}),
			},
		];
	});
}

class DemoProvider implements MetadataProvider {
	readonly id = "demo";
	readonly name = "Demo Metadata";
	readonly version = "1.0.0";

	private http: PluginFetch = async () => {
		throw new Error("Provider not initialized");
	};
	private context: Readonly<Record<string, unknown>> = {};
	private logger: Logger | undefined;

	initialize(context: MetadataProviderContext): void {
		this.http = context.http;
		this.context = context.config;
		this.logger = context.logger;
		if (typeof this.context.apiKey !== "string" || this.context.apiKey.length === 0) {
			throw new Error("Demo Metadata needs an API key");
		}
	}

	private language(hints?: ProviderRequestHints): string {
		return hints?.language ?? (typeof this.context.language === "string" ? this.context.language : "en-US");
	}

	private headers(): Record<string, string> {
		return { authorization: `Bearer ${String(this.context.apiKey ?? "")}` };
	}

	async search(
		_type: CatalogMediaType,
		query: string,
		year?: number,
		hints?: ProviderRequestHints,
	): Promise<ProviderSearchResult[]> {
		const url = new URL("https://api.example.org/search");
		url.searchParams.set("query", query);
		url.searchParams.set("language", this.language(hints));
		if (year !== undefined) url.searchParams.set("year", String(year));

		const response = await this.http(url, { headers: this.headers() });
		if (!response.ok) throw new Error(`Demo search failed: ${response.status}`);

		return asItems(await response.json() as unknown).map((item) => ({
			externalId: item.id,
			title: item.title,
			releaseDate: item.release_date ?? "",
		}));
	}

	async getDetails(
		_type: CatalogMediaType,
		externalId: string,
		hints?: ProviderRequestHints,
	): Promise<ProviderMetadataResult | null> {
		const url = new URL(`https://api.example.org/title/${encodeURIComponent(externalId)}`);
		url.searchParams.set("language", this.language(hints));
		const response = await this.http(url, { headers: this.headers() });
		if (response.status === 404) return null;
		if (!response.ok) throw new Error(`Demo details failed: ${response.status}`);
		const payload: unknown = await response.json();
		if (typeof payload !== "object" || payload === null) return null;
		const item = payload as Partial<ApiItem>;
		if (typeof item.id !== "string" || typeof item.title !== "string") return null;

		return {
			externalId: item.id,
			title: item.title,
			overview: item.overview,
			releaseDate: item.release_date ?? "",
		};
	}

	async getSeasonDetails(_externalId: string, _seasonNumber: number): Promise<null> {
		return null;
	}

	async getEpisodeDetails(_externalId: string, _seasonNumber: number, _episodeNumber: number): Promise<null> {
		return null;
	}

	async test(): Promise<boolean> {
		const response = await this.http("https://api.example.org/health", { headers: this.headers() });
		this.logger?.info("Demo provider health check", { status: response.status });
		return response.ok;
	}
}

export default definePlugin(config, {
	async setup(host) {
		await host.providers.register(new DemoProvider());
	},
});
```

`initialize` is called by the host after `setup()` — not by your code. The provider's `http` comes from `context.http` (guarded fetch), so the `httpFetch` capability is **not** needed for a provider. `hints?.language` carries a per-library language override; fall back to config when it is absent.

## `index.test.ts`

```ts
import { describe, expect, test } from "bun:test";
import type { ReelVaultPlugin } from "@reelvault/sdk/plugin";
import { createPluginTestHost } from "@reelvault/sdk/testing";
import plugin from "./index";

const underTest: ReelVaultPlugin = plugin;

async function setup() {
	const host = createPluginTestHost({
		declaredCapabilities: ["metadataProvider"],
		apiKey: "test-key",
		language: "en-US",
	});
	await underTest.setup(host);
	return host;
}

describe("demo metadata provider", () => {
	test("registers one provider", async () => {
		const host = await setup();
		expect(host.registeredProviders.map((provider) => provider.id)).toEqual(["demo"]);
	});

	test("searches through the provider's guarded http client", async () => {
		const host = await setup();
		const provider = host.registeredProviders[0];
		if (provider === undefined) throw new Error("Provider was not registered");

		await provider.initialize({
			logger: host.logger,
			http: async () =>
				new Response(JSON.stringify({ results: [{ id: "42", title: "Arrival", release_date: "2016-11-11" }] })),
			config: { apiKey: "test-key", language: "en-US" },
		});

		expect(await provider.search("movie", "Arrival", 2016, { language: "fr" })).toEqual([
			{ externalId: "42", title: "Arrival", releaseDate: "2016-11-11" },
		]);
	});

	test("returns null details for an unknown id", async () => {
		const host = await setup();
		const provider = host.registeredProviders[0];
		if (provider === undefined) throw new Error("Provider was not registered");
		await provider.initialize({
			logger: host.logger,
			http: async () => new Response("", { status: 404 }),
			config: { apiKey: "test-key" },
		});
		expect(await provider.getDetails("movie", "missing")).toBeNull();
	});
});
```

## Capabilities — exact list

| Capability | Why |
|---|---|
| `metadataProvider` | `host.providers.register`. Nothing else is needed: outbound requests use the guarded `fetch` supplied in `MetadataProviderContext`. |

Do **not** add `providerAccess` — that is for *consuming* other providers ([Providers](/plugins/providers)). Provider HTTP is guarded by the host; the `hosts` manifest field and the server's `plugins.http.allowedDomains` setting decide which destinations are reachable.

## Common error codes and fixes

| Code / symptom | Fix |
|---|---|
| `plugin.capability_undeclared` | Add `metadataProvider` to `plugin.json` and the matching v2 `permissions` entry. |
| `plugin.registration_limit.providers` | One plugin may register at most 128 providers; combine metadata and subtitle registrations carefully. |
| `plugin.server_too_old` | Raise `minServerVersion` only as far as the API you actually use (this recipe needs 1.4.0). |
| `plugin.manifest_invalid` / `plugin.config_unreadable` | Check the manifest fields and that `config.json` exists and is valid JSON; see [Manifest & capabilities](/plugins/manifest). |
| Provider `fetch` rejected (blocked URL / private address) | Use an https URL listed in `hosts` and allowed by `plugins.http.allowedDomains`; never call global `fetch`. |
| `401` / `403` from the upstream API | The secret is read from `host.config` into the provider context (`field.secret`); verify the admin entered it and that the request sends the header. |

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
- [Metadata & subtitle providers](/plugins/providers) · [Configuration](/plugins/config) · [Manifest & capabilities](/plugins/manifest)
- [Cookbook index](/cookbook/)
