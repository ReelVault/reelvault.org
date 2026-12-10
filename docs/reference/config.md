---
title: Manifest & config reference
description: plugin.json fields, capability names, config field builders, and catalog entries.
outline: [2, 3]
---

# Manifest & config reference

## `plugin.json`

Read **before** your module is imported — the contract that decides whether your code runs. `apiVersion` may be `1` (the default when omitted) or `2`; v2 adds the fields below.

```ts
interface PluginManifest {
  id: string;
  name: string;
  version: string;
  entry: string;
  capabilities: PluginCapabilityName[];
  description?: string;
  homepage?: string;
  license?: string;
  minServerVersion?: string;
  csp?: PluginCspDirectives;
  apiVersion?: 1 | 2;
  isolation?: "in-process" | "process" | "wasm";
  permissions?: PluginPermission[];
  contributes?: PluginContributions;
  dependencies?: PluginDependency[];
  conflictsWith?: string[];
  provides?: PluginServiceContract[];
  requires?: PluginServiceContract[];
  hosts?: string[];
  quotas?: {
    storageBytes?: number;
    httpRequestsPerMinute?: number;
    cpuMsPerCall?: number;
    memoryBytes?: number;
  };
  checksum?: string;
  signature?: string;
}

interface PluginPermission {
  name: PluginCapabilityName;
  reason: string;
}
```

| Field | Notes |
|---|---|
| `id` | Reverse-domain identifier. Only `[A-Za-z0-9._-]`. |
| `version` | Your plugin's semver. |
| `entry` | Module path, relative to the plugin directory, default-exporting the plugin object. |
| `capabilities` | What the plugin uses from the host. Using an undeclared capability aborts loading. See [generated capabilities](/reference/plugin/generated/capabilities). |
| `description` / `homepage` / `license` | Metadata for catalogs and the admin UI. |
| `minServerVersion` | Oldest server release allowed to install the plugin. |
| `apiVersion` | Plugin manifest version (`1` or `2`), not the catalog `apiVersion`. |
| `permissions` | v2 only: a `{ name, reason }` entry for every capability; coverage and non-empty reasons are validated. Grant enforcement is implemented separately. |
| `isolation` | `in-process` is the default and the only supported value in 1.4.0. |
| `contributes` | Declarative operations/events/providers/routes/jobs/ui/services metadata; see [generated operations](/reference/plugin/generated/operations). |
| `dependencies` / `conflictsWith` / `provides` / `requires` | Declared plugin dependencies, conflicts and `{ id, version }` service contracts. |
| `hosts` | Plain `http(s)` hosts the plugin is authored for; outbound access is still governed by `plugins.http.allowedDomains`. |
| `quotas` | Requested per-plugin limits (`storageBytes`, `httpRequestsPerMinute`, `cpuMsPerCall`, `memoryBytes`), range-checked by the validator. |
| `checksum` / `signature` | Package integrity digest and optional catalog signature. |
| `csp` | Extra content-only CSP sources (`img-src`, `media-src`, `connect-src`, `font-src`, `frame-src`). |

Full v1/v2 semantics and a v2 example are in [Manifest & capabilities](/plugins/manifest).

## Capabilities

Capabilities are the host access gate: each `host.*` call asserts the matching capability at runtime. v2 additionally requires a `permissions` entry with a `reason` for every declared capability; that coverage requirement is validated when the manifest is read.

The current names — and the operations that require them — are generated from the SDK contract in [Generated capabilities](/reference/plugin/generated/capabilities). Declare the narrowest set you need; capabilities are shown to the admin at install time and asserted at runtime.

## Config schema

Configuration is declared with `defineConfig` next to the entry (see [Configuration](/plugins/config)):

```ts
import { defineConfig, field, type InferConfig } from "@reelvault/sdk/plugin";

const config = defineConfig({
  apiKey: field.secret({ label: "API key", required: true, default: "" }),
  language: field.string({ label: "Language", default: "en-US" }),
  region: field.select({ label: "Region", options: [{ label: "US", value: "us" }], default: "us" }),
  maxResults: field.number({ label: "Max results", default: 20, min: 1, max: 50 }),
  includeAdult: field.boolean({ label: "Include adult", default: false }),
});
```

Each builder returns a typed field. The admin form descriptors (`PluginConfigField[]`) are derived from the specs, and `host.config` is the parsed, typed result. `label`, `description` and select option labels take plain text or a locale map (`{ en: "…", pl: "…" }`).

| Builder | Value type | Extras |
|---|---|---|
| `field.string` | `string` | `default`, `required`, `pattern`, `minLength`, `maxLength` |
| `field.secret` | `string` | `default`, `required` |
| `field.number` | `number` | `default`, `min`, `max`, `step` |
| `field.boolean` | `boolean` | `default` |
| `field.select` | union of `options[].value` | `options`, `default` |

A field with a `default` is always present after parsing; without one it can be `undefined`.

## UI manifest (`ui.json`)

```ts
interface PluginUiManifest {
  name: string;
  version: string;
  defaultLocale?: string;
  entry: string;                                  // required only for custom-element tags
  pages?: PluginPageContribution[];
  dialogs?: PluginDialogContribution[];
  tabs?: Partial<Record<"details" | "admin-plugin" | "settings", PluginTabContribution[]>>;
  slots?: Partial<Record<PluginSlotName, PluginSlotContribution[]>>;
  playbackPreRoll?: { endpoint: string };
  searchProvider?: { endpoint: string; requestEndpoint?: string; itemPage?: string };
}
```

```ts
type PluginSlotName =
  | "root-floating-overlay" | "player-footer" | "dashboard-section"
  | "details-action-bar" | "details-dropdown" | "media-file-card-actions"
  | "admin-sidebar-plugin-section" | "navbar-profile-menu";

type PluginLocalizedText = string | Record<string, string>;
```

A surface renders through exactly one of `tag`, `schema` or `schemaRef`. Full details in [Frontend (ui.json)](/plugins/ui).

## Catalog entry

A catalog is any static URL serving `reelvault-catalog.json` with `apiVersion: 1`.

```ts
interface PluginCatalogEntry {
  id: string;
  name: string;
  version: string;       // latest release, semver
  category: "metadata" | "subtitles" | "automation" | "integrations" | "ui" | "other";
  downloadUrl: string;   // https only
  checksum: string;      // "sha256-" + 64 hex chars
  description?: string;
  homepage?: string;     // https only
  iconUrl?: string;      // https only
  changelog?: string;
  date?: string;
  capabilities?: string[];
  versions?: PluginCatalogVersionEntry[]; // older installable releases, newest first
}

interface PluginCatalogVersionEntry {
  version: string;       // semver, unique within the entry
  downloadUrl: string;   // https only
  checksum: string;      // "sha256-" + 64 hex chars
  date?: string;
  changelog?: string;
}
```

Top-level fields describe the latest release; `versions[]` keeps older installable archives (max 50 per entry). Installing a specific version is the update/rollback path. See [Publishing & catalogs](/plugins/publishing).

## Versions

| Constant | Import | Value |
|---|---|---|
| `PLUGIN_UI_PROTOCOL_VERSION` | `@reelvault/sdk/plugin` / `@reelvault/sdk/ui` | `2` |
