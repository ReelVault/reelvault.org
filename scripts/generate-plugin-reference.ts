/**
 * Generates the plugin reference pages from the SDK's generated contract.
 *
 * Usage:
 * - `bun run generate:plugin-reference` — write the pages under docs/reference/plugin/generated/.
 * - `bun run check:plugin-reference`   — compare without writing, exit 1 on drift.
 *
 * Configuration (env):
 * - `PLUGIN_CONTRACT_PATH` — alternative path to plugin-contract.json (absolute or cwd-relative).
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

interface ContractOperation {
	id: string;
	capability: string;
	phases: string[];
}

interface PluginContract {
	sdkVersion: string;
	capabilities: string[];
	operations: ContractOperation[];
	events: string[];
	limits: Record<string, unknown>;
}

const DOCS_ROOT = resolve(import.meta.dir, "../docs");
const OUTPUT_DIR = resolve(DOCS_ROOT, "reference/plugin/generated");
const DEFAULT_CONTRACT_PATH = resolve(import.meta.dir, "../../sdk/generated/plugin-contract.json");
const CONTRACT_PATH = resolve(process.env.PLUGIN_CONTRACT_PATH ?? DEFAULT_CONTRACT_PATH);
const GENERATED_NOTE = `::: warning Generated page
Do not edit by hand. This page is generated from \`../sdk/generated/plugin-contract.json\` by \`bun run generate:plugin-reference\`; regenerate it after the SDK contract changes.
:::`;

/** Render a contract value as a stable, readable Markdown cell. */
function formatValue(value: unknown): string {
	if (typeof value === "number" || typeof value === "boolean") return String(value);
	if (typeof value === "string") return `\`${value}\``;
	if (Array.isArray(value)) return value.map((entry) => formatValue(entry)).join(", ") || "—";
	if (value && typeof value === "object") return `\`${JSON.stringify(value)}\``;
	return "—";
}

function formatList(values: readonly string[]): string {
	return values.length === 0 ? "—" : values.map((value) => `\`${value}\``).join(", ");
}

function frontmatter(title: string, description: string): string {
	return `---\ntitle: ${title}\ndescription: ${description}\noutline: [2, 3]\n---\n`;
}

/** A phase example is emitted only when the operation actually exposes that phase. */
function phaseExample(operation: ContractOperation, phase: string): string {
	const id = operation.id;
	if (phase === "before") {
		return `// before — change the input, or return undefined to keep it as-is.
host.operations.before("${id}", (input) => {
	const next: PluginOperationInput<"${id}"> = { ...input };
	return next;
});`;
	}
	if (phase === "around") {
		return `// around — wrap the core call; call next() exactly once.
host.operations.around("${id}", async (input, next) => {
	const output = await next();
	return output;
});`;
	}
	return `// after — change the final value, or return undefined to keep it as-is.
host.operations.after("${id}", (_input, output) => {
	const next: PluginOperationOutput<"${id}"> = { ...output };
	return next;
});`;
}

function capabilitiesPage(contract: PluginContract): string {
	const operationsByCapability = new Map<string, string[]>();
	for (const operation of contract.operations) {
		const list = operationsByCapability.get(operation.capability) ?? [];
		list.push(operation.id);
		operationsByCapability.set(operation.capability, list);
	}

	let page = frontmatter(
		"Generated capabilities",
		"Capability names from the SDK contract and the operations that require them.",
	);
	page += "\n# Generated capabilities\n\n";
	page += `${GENERATED_NOTE}\n\n`;
	page += "Capabilities are declared in `plugin.json` and asserted when a plugin touches a `host.*` API. ";
	page += "Using an API without declaring its capability aborts loading. ";
	page += "See [Manifest & capabilities](/plugins/manifest) for the field reference.\n\n";
	page += "## How to declare\n\n";
	page += "Add each capability you use to `capabilities`. A v2 manifest also needs a matching `permissions` entry with a reason for every capability:\n\n";
	page += "```json\n";
	page += "{\n\t\"apiVersion\": 2,\n\t\"capabilities\": [\"jobs\", \"httpRoute\"],\n\t\"permissions\": [\n\t\t{ \"name\": \"jobs\", \"reason\": \"Queue background refreshes\" },\n\t\t{ \"name\": \"httpRoute\", \"reason\": \"Expose the plugin's settings endpoints\" }\n\t]\n}\n";
	page += "```\n\n";
	page += "The v2 coverage and reason checks are part of manifest validation; grant enforcement is implemented separately. ";
	page += "See [Generated operations](/reference/plugin/generated/operations) for operation-specific requirements.\n\n";
	page += "## Capabilities\n\n";
	page += "| Capability | Operations that require it |\n|---|---|\n";
	for (const capability of contract.capabilities) {
		const ids = operationsByCapability.get(capability) ?? [];
		page += `| \`${capability}\` | ${formatList(ids)} |\n`;
	}
	page += "\nSDK contract version: `" + contract.sdkVersion + "`.\n";
	return page;
}

function operationsPage(contract: PluginContract): string {
	let page = frontmatter(
		"Generated operations",
		"Operation ids, required capabilities and phases from the SDK contract.",
	);
	page += "\n# Generated operations\n\n";
	page += `${GENERATED_NOTE}\n\n`;
	page += "Operations are typed interception points on `host.operations`. ";
	page += "See the [operations guide](/plugins/operations) for the phase semantics.\n\n";
	page += "| Operation | Capability | Phases |\n|---|---|---|\n";
	for (const operation of contract.operations) {
		page += `| \`${operation.id}\` | \`${operation.capability}\` | ${formatList(operation.phases)} |\n`;
	}

	for (const operation of contract.operations) {
		page += `\n## \`${operation.id}\`\n\n`;
		page += `- Capability: \`${operation.capability}\`\n`;
		page += `- Phases: ${formatList(operation.phases)}\n\n`;
		const examples = operation.phases.filter((phase) => ["before", "around", "after"].includes(phase));
		if (examples.length === 0) {
			page += "This operation has no interception phases in the contract.\n";
			continue;
		}
		page += "Minimal example:\n\n";
		page += "```ts\n";
		page += "import { type PluginOperationInput, type PluginOperationOutput } from \"@reelvault/sdk/plugin\";\n\n";
		page += `${examples.map((phase) => phaseExample(operation, phase)).join("\n\n")}\n`;
		page += "```\n";
		page += "\n`before` and `after` may return `undefined` to keep the current value; `around` must return the operation's output. ";
		page += "A `rejectPluginOperation(message)` stops the chain without counting it as a plugin failure.\n";
	}
	page += "\nSDK contract version: `" + contract.sdkVersion + "`.\n";
	return page;
}

function eventsPage(contract: PluginContract): string {
	let page = frontmatter(
		"Generated events",
		"Event names from the SDK contract, with a link to payload types and worked handler examples.",
	);
	page += "\n# Generated events\n\n";
	page += `${GENERATED_NOTE}\n\n`;
	page += "::: tip Payload shapes\n";
	page += "This page lists names only. The full payload map, handler envelope and more examples are in ";
	page += "[Plugin events & hooks](/reference/plugin/events).\n:::\n\n";
	page += "Payload types live in `@reelvault/sdk/plugin` (`PluginEventDataMap`).\n\n";
	page += "## Event names\n\n";
	for (const event of contract.events) page += `- \`${event}\`\n`;
	page += "\n## Worked payload example\n\n";
	page += "A handler receives its event payload merged with the envelope; destructure the fields you need:\n\n";
	page += "```ts\n";
	page += `host.events.on("media.file.technical-data-updated", ({ mediaFileId, size, sourceMtimeMs, audioChanged }) => {\n`;
	page += "  host.logger.info(\"Technical data changed\", { mediaFileId, size, sourceMtimeMs, audioChanged });\n";
	page += "});\n\n";
	page += "host.events.on(\"media.file.ready\", ({ libraryId, mediaFileId, metadataId }) => {\n";
	page += "  host.logger.info(\"Media file ready\", { libraryId, mediaFileId, metadataId });\n";
	page += "});\n";
	page += "```\n\n";
	page += "`size`, `sourceMtimeMs` and `audioChanged` are the source revision's freshness fingerprint ";
	page += "([Host API](/plugins/host-api#hostmedia)); see [Plugin events & hooks](/reference/plugin/events) for every payload.\n\n";
	page += "SDK contract version: `" + contract.sdkVersion + "`.\n";
	return page;
}

function limitsPage(contract: PluginContract): string {
	let page = frontmatter(
		"Generated limits",
		"Runtime limits from the SDK contract.",
	);
	page += "\n# Generated limits\n\n";
	page += `${GENERATED_NOTE}\n\n`;
	page += "Values below are taken verbatim from the SDK contract; use them instead of hard-coded numbers.\n\n";
	page += "| Limit | Value |\n|---|---|\n";
	for (const [name, value] of Object.entries(contract.limits)) {
		page += `| \`${name}\` | ${formatValue(value)} |\n`;
	}
	page += "\nSDK contract version: `" + contract.sdkVersion + "`.\n";
	return page;
}

function expectedPages(contract: PluginContract): Map<string, string> {
	return new Map([
		["capabilities.md", capabilitiesPage(contract)],
		["operations.md", operationsPage(contract)],
		["events.md", eventsPage(contract)],
		["limits.md", limitsPage(contract)],
	]);
}

function firstDifference(actual: string, expected: string): string {
	const actualLines = actual.split("\n");
	const expectedLines = expected.split("\n");
	for (let index = 0; index < Math.max(actualLines.length, expectedLines.length); index += 1) {
		if (actualLines[index] !== expectedLines[index]) {
			return `  line ${index + 1}: expected ${JSON.stringify(expectedLines[index] ?? null)}, found ${JSON.stringify(actualLines[index] ?? null)}`;
		}
	}
	return "  contents differ";
}

const raw = readFileSync(CONTRACT_PATH, "utf8");
const contract = JSON.parse(raw) as PluginContract;
const pages = expectedPages(contract);
const relativeContractPath = process.env.PLUGIN_CONTRACT_PATH ?? "../sdk/generated/plugin-contract.json";

if (process.argv.includes("--check")) {
	const drift: string[] = [];
	for (const [name, expected] of pages) {
		const path = join(OUTPUT_DIR, name);
		let actual: string;
		try {
			actual = readFileSync(path, "utf8");
		} catch {
			drift.push(`  ${name}: missing (run bun run generate:plugin-reference)`);
			continue;
		}
		if (actual !== expected) drift.push(`  ${name}: ${firstDifference(actual, expected)}`);
	}
	const unexpected = existsSync(OUTPUT_DIR)
		? readdirSync(OUTPUT_DIR, { withFileTypes: true })
				.filter((entry) => entry.isFile() && entry.name.endsWith(".md") && !pages.has(entry.name))
				.map((entry) => entry.name)
		: [];
	for (const name of unexpected) drift.push(`  ${name}: unexpected generated file (remove it)`);
	if (drift.length > 0) {
		console.error(`plugin reference is stale (contract: ${relativeContractPath}):\n${drift.join("\n")}`);
		process.exit(1);
	}
	console.log(`plugin reference is up to date: ${pages.size} pages (contract: ${relativeContractPath})`);
} else {
	mkdirSync(OUTPUT_DIR, { recursive: true });
	for (const [name, markdown] of pages) {
		writeFileSync(join(OUTPUT_DIR, name), markdown, "utf8");
	}
	console.log(`generate-plugin-reference: wrote ${pages.size} pages to docs/reference/plugin/generated/ (contract: ${relativeContractPath})`);
}
