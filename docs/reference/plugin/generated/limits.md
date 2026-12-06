---
title: Generated limits
description: Runtime limits from the SDK contract.
outline: [2, 3]
---

# Generated limits

::: warning Generated page
Do not edit by hand. This page is generated from `../sdk/generated/plugin-contract.json` by `bun run generate:plugin-reference`; regenerate it after the SDK contract changes.
:::

Values below are taken verbatim from the SDK contract; use them instead of hard-coded numbers.

| Limit | Value |
|---|---|
| `storageKeyPattern` | `^[A-Za-z0-9][A-Za-z0-9._-]*$` |
| `maxStorageKeyLength` | 128 |
| `maxStorageValueBytes` | 65536 |
| `maxStorageKeys` | 10000 |
| `maxBlobBytes` | 20971520 |
| `maxBlobTotalBytes` | 104857600 |
| `maxBlobRetentionMs` | 2592000000 |
| `maxContentTypeLength` | 255 |
| `allowedArtifactContentTypes` | `text/vtt`, `text/plain`, `application/json`, `image/webp`, `image/png`, `image/jpeg` |
| `maxArtifactBytes` | 104857600 |
| `maxArtifactTotalBytes` | 536870912 |
| `hookTimeoutMs` | 5000 |
| `accessPolicyTimeoutMs` | 1000 |
| `eventHandlerTimeoutMs` | 5000 |
| `eventConcurrency` | 8 |

SDK contract version: `1.5.0`.
