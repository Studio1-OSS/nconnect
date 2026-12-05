#!/usr/bin/env node
/**
 * Keep the website's model lineup in step with the live Nebius Token Factory catalog.
 *
 * Compares `GET /v1/models?verbose=true` with site/src/data/models.json and:
 *   - adds every new chat model (name, context, vision, landing note, docs "best for" line),
 *   - points the launch banner at the newest one and puts it first on the landing page,
 *   - resolves a logo: the known vendor's logo, or for a new vendor its Hugging Face
 *     organization avatar, saved to site/public/logos/,
 *   - adds new models to the featured list in site/public/llms.txt,
 *   - removes models Nebius no longer serves (and clears the banner if it pointed at one).
 *
 * Model ids listed under "ignored" in models.json are never added; move an id there to
 * keep it off the site for good.
 *
 * The "best for" line is written by a small Nebius model from the API description, with
 * a rule-based fallback, so the run needs nothing but NEBIUS_API_KEY.
 *
 * Usage:
 *   NEBIUS_API_KEY=... node scripts/sync-models.mjs [options]
 *
 * Options:
 *   --dry-run            print what would change, write nothing
 *   --summary <path>     write a Markdown summary (used as the pull request body)
 *   --from-file <path>   read the catalog from a saved /v1/models response instead of the API
 *   --no-llm             use the rule-based "best for" line only
 *   --no-logo-fetch      do not fetch logos for new vendors from Hugging Face
 *
 * Environment:
 *   NEBIUS_API_KEY            required unless --from-file
 *   NEBIUS_BASE_URL           default https://api.tokenfactory.nebius.com/v1
 *   SYNC_MODELS_LLM_MODEL     model that writes the "best for" line (default zai-org/GLM-5.3-Flash)
 *   GITHUB_OUTPUT             when set (in Actions), receives `changed` and `title`
 *
 * Exit codes: 0 success (changed or not), 1 error, 2 refused because too many models
 * would be removed at once (usually a partial API response).
 */

import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const catalogPath = join(root, "site/src/data/models.json");
const llmsPath = join(root, "site/public/llms.txt");
const logosDir = join(root, "site/public/logos");

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

const dryRun = flag("--dry-run");
const useLlm = !flag("--no-llm");
const fetchLogos = !flag("--no-logo-fetch");
const summaryPath = option("--summary");
const fromFile = option("--from-file");

const baseUrl = (process.env.NEBIUS_BASE_URL ?? "https://api.tokenfactory.nebius.com/v1").replace(
  /\/$/,
  "",
);
const apiKey = process.env.NEBIUS_API_KEY;
const llmModel = process.env.SYNC_MODELS_LLM_MODEL ?? "zai-org/GLM-5.3-Flash";

// ---------------------------------------------------------------------------
// Helpers

function log(...parts) {
  console.error(...parts);
}

function formatContext(tokens) {
  const n = Number(tokens);
  if (!Number.isFinite(n) || n <= 0) return "?";
  if (n >= 1_000_000) return `${Math.round((n / 1_048_576) * 10) / 10}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`;
  return String(n);
}

function perMillion(value) {
  const n = typeof value === "string" ? Number.parseFloat(value) : (value ?? 0);
  if (!Number.isFinite(n)) return "?";
  return `$${(n * 1_000_000).toFixed(2).replace(/\.00$/, "")}`;
}

/** "Kimi-K3.1-Pro" -> "Kimi K3.1 Pro", "Nemotron-3_5-Lightning" -> "Nemotron 3.5 Lightning". */
function prettyName(model) {
  const raw = model.name || model.id.split("/").pop();
  return raw
    .replace(/(\d)_(\d)/g, "$1.$2")
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isChatModel(model) {
  const modality = model.architecture?.modality ?? "";
  return modality.endsWith("->text");
}

function hasVision(model) {
  return (model.architecture?.modality ?? "").split("->")[0].includes("image");
}

function playgroundUrl(id) {
  return `https://tokenfactory.nebius.com/playground?models=${id}`;
}

function ruleBasedBestFor(model) {
  const features = model.supported_features ?? [];
  const inputPrice = Number.parseFloat(model.pricing?.prompt ?? "NaN") * 1_000_000;
  const parts = [];
  if (Number.isFinite(inputPrice) && inputPrice > 0 && inputPrice <= 0.3) parts.push("Fast, cheap");
  else if (features.includes("reasoning")) parts.push("Reasoning");
  else parts.push("General");
  if (features.includes("tools")) parts.push("tool use");
  if (hasVision(model)) parts.push("images");
  return parts.join(", ");
}

async function llmBestFor(model, examples) {
  const body = {
    model: llmModel,
    temperature: 0.2,
    max_tokens: 600,
    messages: [
      {
        role: "system",
        content:
          "You write the 'Best for' column of a table of AI models for a developer tool. " +
          "Reply with one line of 2 to 6 words, no quotes, no trailing period. " +
          `Match the style of these existing rows: ${examples.map((e) => `"${e}"`).join(", ")}.`,
      },
      {
        role: "user",
        content: JSON.stringify({
          id: model.id,
          name: model.name,
          description: model.description,
          modality: model.architecture?.modality,
          context_length: model.context_length,
          features: model.supported_features,
          price_per_million_input: perMillion(model.pricing?.prompt),
          price_per_million_output: perMillion(model.pricing?.completion),
        }),
      },
    ],
  };
  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`chat/completions ${res.status}`);
  const json = await res.json();
  const text = String(json?.choices?.[0]?.message?.content ?? "")
    .replace(/<think>[\s\S]*?<\/think>/g, "")
    .trim()
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .pop();
  const line = (text ?? "").replace(/^["'`]+|["'`.]+$/g, "").trim();
  if (line.length < 3 || line.length > 48)
    throw new Error(`unusable reply: ${JSON.stringify(text)}`);
  return line;
}

/** Look up a new vendor's display name and avatar on Hugging Face (ids mostly mirror HF orgs). */
async function resolveVendorFromHuggingFace(key) {
  let info = null;
  for (const kind of ["organizations", "users"]) {
    try {
      const res = await fetch(
        `https://huggingface.co/api/${kind}/${encodeURIComponent(key)}/overview`,
        { signal: AbortSignal.timeout(15_000) },
      );
      if (res.ok) {
        info = await res.json();
        break;
      }
    } catch (error) {
      log(`  Hugging Face lookup for ${key} failed: ${error.message}`);
    }
  }
  if (!info) return { label: key, logo: null };
  const label = info.fullname || key;
  if (!info.avatarUrl || !fetchLogos) return { label, logo: null };
  try {
    const img = await fetch(info.avatarUrl, { signal: AbortSignal.timeout(15_000) });
    if (!img.ok) return { label, logo: null };
    const type = img.headers.get("content-type") ?? "";
    const ext = type.includes("svg")
      ? "svg"
      : type.includes("jpeg")
        ? "jpg"
        : type.includes("webp")
          ? "webp"
          : "png";
    const file = `${key.toLowerCase().replace(/[^a-z0-9-]/g, "-")}.${ext}`;
    const bytes = Buffer.from(await img.arrayBuffer());
    return { label, logo: `/logos/${file}`, write: { path: join(logosDir, file), bytes } };
  } catch (error) {
    log(`  Downloading the ${key} avatar failed: ${error.message}`);
    return { label, logo: null };
  }
}

async function fetchLiveModels() {
  if (fromFile) {
    const body = JSON.parse(readFileSync(fromFile, "utf8"));
    return Array.isArray(body?.data) ? body.data : [];
  }
  if (!apiKey) {
    log("NEBIUS_API_KEY is not set.");
    process.exit(1);
  }
  const res = await fetch(`${baseUrl}/models?verbose=true`, {
    headers: { Authorization: `Bearer ${apiKey}` },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) {
    log(`GET /models?verbose=true failed: ${res.status} ${res.statusText}`);
    log(await res.text());
    process.exit(1);
  }
  const body = await res.json();
  return Array.isArray(body?.data) ? body.data : [];
}

/** Append bullets to the "Featured flagship models" list in llms.txt. */
function addToLlmsTxt(text, lines) {
  const all = text.split("\n");
  const header = all.findIndex((line) => line.startsWith("Featured flagship models"));
  if (header < 0) return null;
  let i = header + 1;
  while (i < all.length && all[i].trim() === "") i++;
  while (i < all.length && all[i].startsWith("- ")) i++;
  all.splice(i, 0, ...lines);
  return all.join("\n");
}

// ---------------------------------------------------------------------------
// Main

const catalog = JSON.parse(readFileSync(catalogPath, "utf8"));
const live = await fetchLiveModels();
if (live.length === 0) {
  log("Nebius returned no models; refusing to change anything.");
  process.exit(2);
}

const liveById = new Map(live.map((m) => [m.id, m]));
const known = new Set(catalog.models.map((m) => m.id));
const ignored = new Set(catalog.ignored ?? []);

const added = live
  .filter((m) => isChatModel(m) && !known.has(m.id) && !ignored.has(m.id))
  .sort((a, b) => (b.created ?? 0) - (a.created ?? 0));
const retired = catalog.models.filter((m) => !liveById.has(m.id));

const maxRemovals = Math.max(3, Math.floor(catalog.models.length / 3));
if (retired.length > maxRemovals) {
  log(
    `${retired.length} of ${catalog.models.length} site models are missing from the live catalog; ` +
      "that looks like a partial API response, so nothing was changed.",
  );
  process.exit(2);
}

const notes = []; // things a reviewer should look at
const files = []; // extra files to write (logos)
const addedRows = [];
const examples = catalog.models.map((m) => m.bestFor).slice(0, 8);

for (const model of added) {
  const vendorKey = model.id.split("/")[0];
  let vendor = catalog.vendors[vendorKey];
  if (!vendor) {
    log(`New vendor ${vendorKey}: looking it up on Hugging Face`);
    const resolved = await resolveVendorFromHuggingFace(vendorKey);
    vendor = { label: resolved.label, logo: resolved.logo };
    catalog.vendors[vendorKey] = vendor;
    if (resolved.write) files.push(resolved.write);
    notes.push(
      resolved.logo
        ? `New vendor **${resolved.label}** (\`${vendorKey}\`): logo fetched from its Hugging Face avatar to \`site/public${resolved.logo}\`. Check that it looks right.`
        : `New vendor **${resolved.label}** (\`${vendorKey}\`): no logo found. Add one under \`site/public/logos/\` and set it in \`vendors\` in \`models.json\`.`,
    );
  }

  const context = formatContext(model.context_length);
  const vision = hasVision(model);
  let bestFor = ruleBasedBestFor(model);
  let bestForSource = "rules";
  if (useLlm && apiKey) {
    try {
      bestFor = await llmBestFor(model, examples);
      bestForSource = llmModel;
    } catch (error) {
      log(`  "best for" via ${llmModel} failed for ${model.id}: ${error.message}; using rules`);
    }
  }

  const row = {
    id: model.id,
    name: prettyName(model),
    bestFor,
    note: `${vendor.label} · ${context} context${vision ? " · vision" : ""}`,
    href: playgroundUrl(model.id),
    context,
    vision,
  };
  addedRows.push({ row, model, vendor, bestForSource });
}

// Models: new ones go right after the default model, newest first.
let models = catalog.models.filter((m) => liveById.has(m.id));
const defaultIndex = models.findIndex((m) => m.id === catalog.defaultModelId);
models.splice(defaultIndex + 1, 0, ...addedRows.map((a) => a.row));
catalog.models = models;

// Landing highlights: new ones first, retired ones out, trimmed to the limit (never the default).
const limit = catalog.highlightLimit ?? 10;
let highlights = [
  ...addedRows.map((a) => a.row.id),
  ...catalog.highlights.filter((id) => liveById.has(id)),
];
highlights = [...new Set(highlights)];
while (highlights.length > limit) {
  const drop = highlights.findLastIndex((id) => id !== catalog.defaultModelId);
  highlights.splice(drop, 1);
}
catalog.highlights = highlights;

// Banner: announce the newest addition; clear it if its model was retired.
const previousBanner = catalog.banner?.modelId ?? null;
if (addedRows.length > 0) {
  catalog.banner = { modelId: addedRows[0].row.id };
} else if (previousBanner && !liveById.has(previousBanner)) {
  catalog.banner = { modelId: null };
}
const bannerChanged = (catalog.banner?.modelId ?? null) !== previousBanner;

if (!liveById.has(catalog.defaultModelId)) {
  notes.push(
    `The default model \`${catalog.defaultModelId}\` is no longer served by Nebius. ` +
      "Pick a new default in the CLI and update `defaultModelId` in `models.json`.",
  );
}

// llms.txt
let llmsText = null;
if (addedRows.length > 0) {
  const bullets = addedRows.map(({ row, model, vendor }) => {
    const input = row.vision ? "Accepts images" : "Text-only";
    const price = `${perMillion(model.pricing?.prompt)} / ${perMillion(model.pricing?.completion)} per M input/output tokens`;
    return `- \`${row.id}\` - ${row.name} (${vendor.label}, new). ${input}, ${row.context} context. ${price}. Try it in the playground: ${row.href}`;
  });
  llmsText = addToLlmsTxt(readFileSync(llmsPath, "utf8"), bullets);
  if (llmsText === null)
    notes.push(
      "Could not find the featured model list in `llms.txt`; add the new models there by hand.",
    );
}
if (retired.length > 0) {
  notes.push(
    `Retired models were removed from the site, but \`llms.txt\`, the README and the CLI's bundled snapshot may still mention them: ${retired.map((m) => `\`${m.id}\``).join(", ")}.`,
  );
}

const changed = addedRows.length > 0 || retired.length > 0 || bannerChanged;

// ---------------------------------------------------------------------------
// Report

const title =
  addedRows.length === 1 && retired.length === 0
    ? `Add ${addedRows[0].row.name} to the site (new on Nebius Token Factory)`
    : `Sync site models with Nebius Token Factory (+${addedRows.length} / -${retired.length})`;

const md = [];
md.push("Automated by `scripts/sync-models.mjs` from the live `GET /v1/models` catalog.", "");
if (addedRows.length) {
  md.push("### New models", "");
  md.push(
    "| Model | Id | Context | Vision | Best for | Logo |",
    "| --- | --- | --- | --- | --- | --- |",
  );
  for (const { row, vendor, bestForSource } of addedRows) {
    md.push(
      `| ${row.name} | \`${row.id}\` | ${row.context} | ${row.vision ? "Yes" : "No"} | ${row.bestFor} _(${bestForSource})_ | ${vendor.logo ? `\`${vendor.logo}\`` : "**missing**"} |`,
    );
  }
  md.push("");
}
if (retired.length) {
  md.push("### Removed (no longer served by Nebius)", "");
  for (const m of retired) md.push(`- ${m.name} (\`${m.id}\`)`);
  md.push("");
}
if (bannerChanged) {
  md.push("### Launch banner", "");
  md.push(
    `\`${previousBanner ?? "none"}\` → \`${catalog.banner?.modelId ?? "none (banner hidden)"}\``,
    "",
  );
}
md.push("### Before merging", "");
md.push(
  '- [ ] Names and "best for" lines read well (edit `site/src/data/models.json` on this branch).',
);
md.push("- [ ] Logos look right in the Vercel preview.");
md.push("- [ ] Ids that should stay off the site are moved to `ignored` in `models.json`.");
for (const n of notes) md.push(`- [ ] ${n}`);
const summary = md.join("\n") + "\n";

console.log(changed ? summary : "Site models already match the live Nebius catalog.");

if (!dryRun && changed) {
  writeFileSync(catalogPath, JSON.stringify(catalog, null, 2) + "\n");
  if (llmsText !== null) writeFileSync(llmsPath, llmsText);
  for (const f of files) writeFileSync(f.path, f.bytes);
}
if (summaryPath) writeFileSync(summaryPath, summary);
if (process.env.GITHUB_OUTPUT) {
  appendFileSync(process.env.GITHUB_OUTPUT, `changed=${changed}\ntitle=${title}\n`);
}
