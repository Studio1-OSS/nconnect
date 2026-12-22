import {
  GLM_5_2_ANTHROPIC_CAPABILITIES,
  getDefaultModel,
  getSelectableModels,
  isInSourceCatalog,
  resolveModelByKeys,
  type ModelDefinition,
  findModelById,
} from "@nconnect/models";

import {
  AUTO_MODEL_ALIAS,
  autoModelDefinition,
  isAutoModel,
  type AutoSettings,
} from "../auto-model.js";

export {
  AUTO_FAST_MODEL_ENV,
  AUTO_MODEL_ALIAS,
  AUTO_MODEL_ID,
  AUTO_STRONG_MODEL_ENV,
  autoCandidates,
  isAutoModel,
} from "../auto-model.js";

export const CLAUDE_LOCAL_PROXY_HOST = "127.0.0.1";
export const CLAUDE_MODEL_CAPABILITIES = GLM_5_2_ANTHROPIC_CAPABILITIES;

export type ClaudeModelSelection = {
  alias: string;
  definition: ModelDefinition;
};

/**
 * Candidates for the Haiku-tier backend of Claude Code's built-in subagents
 * (Explore and the like), best first. The first one Nebius currently serves
 * wins, so a retirement moves the tier to the next candidate instead of
 * sending every subagent call to a model that answers 404. History: Kimi K2.7
 * Code until Nebius retired it (2026-11-16), then MiniMax M3.1 Flash until it
 * left the live catalog in December 2026. Inkling 2 Small is next: fast, clean
 * tool calls, images, $0.30 / $1.00 per M. GLM 5.3 Flash is left out on
 * purpose: it is the default model, and a request for the Haiku model is not
 * recorded as the user's pick, so sharing it would stop NConnect remembering
 * a switch back to the default.
 */
export const CLAUDE_HAIKU_MODEL_CANDIDATES: readonly string[] = [
  "MiniMaxAI/MiniMax-M3.1-Flash",
  "thinkingmachines/Inkling-2-Small",
  "deepseek-ai/DeepSeek-V4.1-Flash-1017",
  "nvidia/Nemotron-3_5-Lightning",
];

/**
 * The model behind Claude Code's Haiku tier, read from the active catalog: the
 * first candidate in Nebius's own list (bundled fallback rows don't count,
 * since a model Nebius has dropped would still 404), else the default model.
 */
export function claudeHaikuModel(): ModelDefinition {
  for (const id of CLAUDE_HAIKU_MODEL_CANDIDATES) {
    const model = findModelById(id);
    if (model && isInSourceCatalog(id)) {
      return model;
    }
  }
  return getDefaultModel();
}

export function claudeHaikuModelSelection(): ClaudeModelSelection {
  const definition = claudeHaikuModel();
  return { alias: definition.anthropicAlias ?? definition.id, definition };
}

/**
 * Claude-routable models = every model in the live Nebius catalog plus the
 * lightweight Haiku-tier backend Claude Code uses for built-in exploration
 * subagents. Read from the dynamic catalog so it tracks what Nebius serves.
 * Models without a friendly Anthropic alias use their Nebius id directly.
 */
export function getClaudeSupportedModels(): readonly ClaudeModelSelection[] {
  const selectable = getSelectableModels().map((definition) => ({
    alias: definition.anthropicAlias ?? definition.id,
    definition,
  }));
  const haiku = claudeHaikuModelSelection();
  const hasHaiku = selectable.some((model) => model.definition.id === haiku.definition.id);
  return hasHaiku ? selectable : [...selectable, haiku];
}

/**
 * Auto as a Claude selection (see ../auto-model.ts). It is offered alongside
 * the real models but kept out of `getClaudeSupportedModels`, so it never
 * fills one of Claude Code's tiers.
 */
export function autoModelSelection(settings?: AutoSettings): ClaudeModelSelection {
  return { alias: AUTO_MODEL_ALIAS, definition: autoModelDefinition(settings) };
}

export function resolveClaudeModel(value: string | undefined): ClaudeModelSelection {
  if (isAutoModel(value)) {
    return autoModelSelection();
  }
  const supported = getClaudeSupportedModels();
  if (supported.length === 0) {
    throw new Error("No Claude models are configured.");
  }
  const found =
    resolveModelByKeys(
      supported.map((model) => model.definition),
      value,
      [(model) => model.anthropicAlias, (model) => model.id],
      getDefaultModel().id,
    ) ?? explicitCatalogModel(value);
  if (!found) {
    const expected = supported
      .map(
        (model) =>
          `${model.definition.anthropicAlias ?? model.definition.id} (${model.definition.id})`,
      )
      .join(", ");
    throw new Error(`Unsupported Claude model "${value}". Expected one of: ${expected}.`);
  }
  return { alias: found.anthropicAlias ?? found.id, definition: found };
}

/**
 * An explicit model id that is in the live catalog but not in the picker
 * (e.g. a model Nebius reports without tool support). The picker is a
 * recommendation, not an allow-list: naming a model on purpose still works.
 */
function explicitCatalogModel(value: string | undefined) {
  return value ? findModelById(value) : undefined;
}
