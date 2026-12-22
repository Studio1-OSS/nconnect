import { afterEach, describe, expect, test } from "vitest";
// The CLI reads the built package; drive the same catalog instance.
import { applyCatalog, buildCatalog, type NebiusApiModel } from "@nconnect/models";
import { claudeTierModels } from "../../cli/src/lib/claude/core.js";
import {
  CLAUDE_HAIKU_MODEL_CANDIDATES,
  claudeHaikuModel,
  getClaudeSupportedModels,
} from "../../cli/src/lib/claude/defaults.js";

const row = (id: string): NebiusApiModel => ({
  id,
  name: id,
  context_length: 1_048_576,
  architecture: { modality: "text+image->text" },
  pricing: { prompt: "0.0000003", completion: "0.000001" },
  supported_features: ["tools", "reasoning"],
});

afterEach(() => {
  applyCatalog(buildCatalog([]) as never);
});

describe("Claude Code Haiku tier (built-in subagents)", () => {
  test("uses MiniMax M3.1 Flash while Nebius serves it", () => {
    applyCatalog(
      buildCatalog([
        row("zai-org/GLM-5.3-Flash"),
        row("MiniMaxAI/MiniMax-M3.1-Flash"),
        row("thinkingmachines/Inkling-2-Small"),
      ]) as never,
    );
    expect(claudeHaikuModel().id).toBe("MiniMaxAI/MiniMax-M3.1-Flash");
  });

  test("moves to the next served candidate once MiniMax M3.1 Flash is retired", () => {
    applyCatalog(
      buildCatalog([
        row("zai-org/GLM-5.3-Flash"),
        row("thinkingmachines/Inkling-2-Small"),
      ]) as never,
    );
    expect(claudeHaikuModel().id).toBe("thinkingmachines/Inkling-2-Small");
    expect(claudeTierModels().HAIKU.definition.id).toBe("thinkingmachines/Inkling-2-Small");
    expect(getClaudeSupportedModels().map((m) => m.definition.id)).not.toContain(
      "MiniMaxAI/MiniMax-M3.1-Flash",
    );
  });

  test("ignores a candidate that is only a bundled fallback row, not served by Nebius", () => {
    // Inkling 2 Small is a bundled fallback, so buildCatalog merges it in even
    // when Nebius omits it; a request for it would still 404.
    applyCatalog(
      buildCatalog([
        row("zai-org/GLM-5.3-Flash"),
        row("deepseek-ai/DeepSeek-V4.1-Flash-1017"),
      ]) as never,
    );
    expect(claudeHaikuModel().id).toBe("deepseek-ai/DeepSeek-V4.1-Flash-1017");
  });

  test("falls back to the default model when no candidate is served", () => {
    applyCatalog(buildCatalog([row("zai-org/GLM-5.3-Flash"), row("lab/other")]) as never);
    expect(claudeHaikuModel().id).toBe("zai-org/GLM-5.3-Flash");
    expect(claudeTierModels().HAIKU.definition.id).toBe("zai-org/GLM-5.3-Flash");
  });

  test("never lists the default model as a candidate", () => {
    expect(CLAUDE_HAIKU_MODEL_CANDIDATES).not.toContain("zai-org/GLM-5.3-Flash");
  });
});
