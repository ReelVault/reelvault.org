---
title: Cookbook — analyzer + ffmpeg job
description: A media analyzer plus an ffmpeg analysis job with captureStdout, a revision-keyed cache and marker writes.
outline: [2, 3]
---

# Analyzer + ffmpeg job

Two different jobs, one recipe:

1. An analyzer derives presentation tags from the file name at scan time.
2. A job runs a bounded ffmpeg pipeline, reads machine-readable output from stdout, caches the result under the file's source revision, and writes native markers.

`host.ffmpeg.runAnalyse` takes **file-level args** (no shell), blocks network protocols, and requires output to stay in server-managed temp dirs or stdout. `captureStdout` returns raw bytes (capped, default 64 MiB) — it is the right tool for PCM/JSON pipelines.

## `plugin.json`

```json
{
	"apiVersion": 2,
	"id": "org.example.audio-scan",
	"name": "Audio Scan",
	"version": "1.0.0",
	"description": "Analyzes audio and writes a chapter marker.",
	"entry": "./index.ts",
	"capabilities": ["mediaAnalyzer", "mediaRead", "ffmpegRun", "markers", "jobs", "storage"],
	"permissions": [
		{ "name": "mediaAnalyzer", "reason": "Derives source and quality tags from file names." },
		{ "name": "mediaRead", "reason": "Reads the media file path and source-revision fingerprint." },
		{ "name": "ffmpegRun", "reason": "Runs a bounded audio extraction pipeline." },
		{ "name": "markers", "reason": "Writes the resulting chapter marker." },
		{ "name": "jobs", "reason": "Runs the analysis outside the request path." },
		{ "name": "storage", "reason": "Caches results keyed by source revision." }
	],
	"isolation": "in-process",
	"minServerVersion": "1.4.0",
	"contributes": {
		"providers": [{ "id": "audio.scan", "kind": "analyzer" }],
		"jobs": ["scan.audio"]
	}
}
```

## `index.ts`

```ts
import {
	definePlugin,
	type MediaAnalysis,
	type MediaAnalyzer,
	type PluginMediaRevision,
	readStored,
	t,
	updateStored,
} from "@reelvault/sdk/plugin";

export const JOB = "scan.audio";

const Summary = t.Object({
	mediaFileId: t.String(),
	revisionKey: t.String(),
	bytes: t.Integer({ minimum: 0 }),
	firstByte: t.Integer({ minimum: 0, maximum: 255 }),
});

function hash(value: string): string {
	let result = 2166136261;
	for (const char of value) {
		result ^= char.charCodeAt(0);
		result = Math.imul(result, 16777619);
	}
	return (result >>> 0).toString(36);
}

function revisionKey(revision: PluginMediaRevision): string {
	return `${revision.size ?? 0}:${revision.sourceMtimeMs ?? 0}:${revision.audioStreams.length}`;
}

function cacheKey(mediaFileId: string, revision: PluginMediaRevision): string {
	return `audio-scan.${hash(mediaFileId)}.${hash(revisionKey(revision))}`;
}

const analyzer: MediaAnalyzer = {
	id: "audio.scan",
	name: "Audio Scan",
	version: "1.0.0",
	analyze({ media }): MediaAnalysis {
		const name = media.fileName.toLowerCase();
		return {
			source: name.includes("bluray") ? "BluRay" : name.includes("web") ? "Web" : null,
			edition: name.includes("extended") ? "Extended" : null,
			qualityTag: /\b(2160p|1080p|720p)\b/.exec(name)?.[1] ?? null,
		};
	},
};

export default definePlugin({
	async setup(host) {
		await host.media.registerAnalyzer(analyzer);

		await host.jobs.register<{ mediaFileId: string }, { status: string; bytes?: number; reason?: string }>({
			name: JOB,
			title: "Scan audio",
			description: "Extracts a short audio envelope and writes a chapter marker.",
			options: { attempts: 1, concurrency: 1, timeoutMs: 11 * 60_000 },
			handler: async (job) => {
				const mediaFileId = job.data.mediaFileId;
				const revision = await host.media.getRevision(mediaFileId);
				if (revision === null) return { status: "skipped", reason: "no_revision" };
				const key = cacheKey(mediaFileId, revision);

				const cached = await readStored(host.storage, key, Summary);
				if (cached !== undefined) return { status: "cached", bytes: cached.bytes };

				const file = await host.media.get(mediaFileId);
				if (file === null || file.filePath === undefined) return { status: "skipped", reason: "missing_file_path" };

				const output = await host.ffmpeg.runAnalyse(
					["-i", file.filePath, "-vn", "-ac", "1", "-ar", "16000", "-f", "s16le", "-"],
					{ captureStdout: true, timeoutMs: 600_000, maxStdoutBytes: 64 * 1024 * 1024 },
				);
				if (output.exitCode !== 0 || output.stdout === undefined) {
					return { status: "error", reason: `ffmpeg_exit_${output.exitCode}` };
				}

				const summary = {
					mediaFileId,
					revisionKey: revisionKey(revision),
					bytes: output.stdout.byteLength,
					firstByte: output.stdout[0] ?? 0,
				};
				await updateStored(host.storage, key, Summary, () => summary);
				await host.markers.set(mediaFileId, [
					{ type: "chapter", startSeconds: 0, endSeconds: 30, label: "Scanned", source: "automatic" },
				]);
				await job.updateProgress?.(100);
				return { status: "analyzed", bytes: summary.bytes };
			},
		});
	},
});
```

Key details:

- `PluginMediaRevision` is the freshness fingerprint (`size`, `sourceMtimeMs`, `audioStreams`). When the source changes, the key changes, so stale results are never reused. A `media.file.technical-data-updated` event is a good place to enqueue a re-scan (add the `eventHandler` capability if you do).
- Storage keys allow only letters, digits, `.`, `_` and `-`, so the logical key is hashed rather than containing `:` or `/`.
- `host.markers.set` **replaces only this plugin's markers**; manual markers and other plugins' markers survive. Marker changes emit `media.markers.updated`.

## `index.test.ts`

```ts
import { describe, expect, spyOn, test } from "bun:test";
import type { PluginMediaRevision } from "@reelvault/sdk/plugin";
import { createPluginTestHost } from "@reelvault/sdk/testing";
import plugin, { JOB } from "./index";

const CAPABILITIES = ["mediaAnalyzer", "mediaRead", "ffmpegRun", "markers", "jobs", "storage"] as const;
const REVISION: PluginMediaRevision = { size: 100, sourceMtimeMs: 1234, audioStreams: [] };

async function setup() {
	const host = createPluginTestHost({ declaredCapabilities: CAPABILITIES });
	await plugin.setup(host);
	host.setMediaFile({ id: "mf-1", metadataId: "md-1", fileName: "ep.mkv", filePath: "/lib/ep.mkv", available: true });
	host.setMediaRevision("mf-1", REVISION);
	return host;
}

describe("audio scan plugin", () => {
	test("registers the analyzer and the job", async () => {
		const host = await setup();
		expect(host.registeredMediaAnalyzers.map((analyzer) => analyzer.id)).toEqual(["audio.scan"]);
		expect(host.registeredJobs.map((job) => job.name)).toEqual([JOB]);
	});

	test("derives tags from the file name", async () => {
		const host = await setup();
		const analyzer = host.registeredMediaAnalyzers[0];
		if (analyzer === undefined) throw new Error("Analyzer was not registered");
		expect(
			analyzer.analyze({
				media: { id: "mf-1", metadataId: "md-1", fileName: "show.1080p.BluRay.Extended.mkv", available: true },
				logger: host.logger,
			}),
		).toMatchObject({ source: "BluRay", edition: "Extended", qualityTag: "1080p" });
	});

	test("runs ffmpeg with stdout capture, writes a marker and caches by revision", async () => {
		const host = await setup();
		interface AnalyseOptions {
			captureStdout?: boolean | undefined;
			timeoutMs?: number | undefined;
			maxStdoutBytes?: number | undefined;
		}
		const calls: Array<{ args: string[]; options: AnalyseOptions | undefined }> = [];
		const run = spyOn(host.ffmpeg, "runAnalyse").mockImplementation((...args: unknown[]) => {
			calls.push({ args: (args[0] as string[]) ?? [], options: args[1] as AnalyseOptions | undefined });
			return Promise.resolve({ exitCode: 0, stderr: "", stdout: new Uint8Array([3, 4, 5, 6]) });
		});

		expect(await host.runJob(JOB, { mediaFileId: "mf-1" })).toMatchObject({ status: "analyzed", bytes: 4 });
		expect(calls[0]?.args).toEqual(["-i", "/lib/ep.mkv", "-vn", "-ac", "1", "-ar", "16000", "-f", "s16le", "-"]);
		expect(calls[0]?.options).toMatchObject({ captureStdout: true });
		expect(host.getAllMarkers("mf-1").map((marker) => marker.type)).toEqual(["chapter"]);
		expect(host.jobProgress.at(-1)?.percent).toBe(100);

		expect(await host.runJob(JOB, { mediaFileId: "mf-1" })).toMatchObject({ status: "cached", bytes: 4 });
		expect(run).toHaveBeenCalledTimes(1);
		expect(host.getAllMarkers("mf-1")).toHaveLength(1);
	});

	test("a non-zero ffmpeg exit is reported without writing markers", async () => {
		const host = await setup();
		host.setFfmpegAnalyseResult({ exitCode: 1, stderr: "decode failed" });
		expect(await host.runJob(JOB, { mediaFileId: "mf-1" })).toMatchObject({ status: "error", reason: "ffmpeg_exit_1" });
		expect(host.getAllMarkers("mf-1")).toHaveLength(0);
	});
});
```

`spyOn(host.ffmpeg, "runAnalyse")` records the file-level args and analysis options while returning deterministic stdout; the error test uses `setFfmpegAnalyseResult` instead. Neither needs a real ffmpeg binary.

## Capabilities — exact list

| Capability | Why |
|---|---|
| `mediaAnalyzer` | `host.media.registerAnalyzer`. |
| `mediaRead` | `host.media.getRevision` and `host.media.get` (file path). |
| `ffmpegRun` | `host.ffmpeg.runAnalyse` with `captureStdout`. |
| `markers` | `host.markers.set`. |
| `jobs` | `host.jobs.register` for the analysis job. |
| `storage` | `readStored` / `updateStored` for the revision-keyed cache. |

## Common error codes and fixes

| Code / symptom | Fix |
|---|---|
| `plugin.capability_undeclared` | All six capabilities above are asserted at runtime; add matching v2 `permissions`. |
| `plugin.registration_limit.analyzers` / `plugin.registration_limit.jobs` | At most 128 providers/analyzers and 32 jobs. |
| `plugin.marker_invalid_range` | Markers need `0 <= startSeconds <= endSeconds`; seed a media file before writing. |
| `media_file.not_found` | `host.markers.set` requires a known media file — check `host.media.get` first (this recipe does). |
| `plugin.storage.invalid_key` | Hash ids/revisions; only `[A-Za-z0-9._-]` is allowed and keys are ≤ 128 chars. |
| `plugin.storage.value_too_large` | Values are capped at 64 KiB — store a small summary, not the full PCM. |
| `plugin.timeout` | Lower `maxStdoutBytes` or split the pipeline; the job's `timeoutMs` must exceed the analysis timeout. |
| `skipped / missing_file_path` | `PluginMediaFile.filePath` is optional; handle its absence instead of throwing. |
| Cache never invalidates | Key on the whole revision, not just the file id; clear old keys from storage after upgrades. |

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
- [Metadata & subtitle providers](/plugins/providers#media-analyzers) · [Host API](/plugins/host-api#hostffmpeg) · [Testing host](/sdk/testing)
- [Cookbook index](/cookbook/)
