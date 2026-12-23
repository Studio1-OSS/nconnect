import type { ReactNode } from "react";
import {
  ClaudeMark,
  DeepSeekMark,
  GrokMark,
  OpenCodeMark,
  PiMark,
  PrimeMark,
} from "../routes/index";
import { defaultModelId, logoOf, siteModels } from "../data/models";

export const installCommand = "curl -fsSL https://nconnect.sh/install.sh | bash";
export const githubUrl = "https://github.com/Studio1-OSS/nconnect";
export const changelogUrl = `${githubUrl}/blob/main/CHANGELOG.md`;
export const nebiusApiKeysUrl = "https://tokenfactory.nebius.com/?modals=create-api-key";
export const tavilyUrl = "https://app.tavily.com";
export const llmsUrl = "https://nconnect.sh/llms.txt";

export type HarnessMode = "Proxied" | "Spawned" | "Editor";

export const harnesses: Array<{
  name: string;
  command: string;
  mode: HarnessMode;
  note: string;
  logo: ReactNode;
  /** Slug under /docs/tutorials/ with a worked example for this harness. */
  tutorial?: string;
}> = [
  {
    name: "Claude Code",
    tutorial: "kimi-k3-claude-code",
    command: "nclaude",
    mode: "Proxied",
    note: "Anthropic Messages API translated to Nebius.",
    logo: <ClaudeMark />,
  },
  {
    name: "Codex CLI",
    tutorial: "glm-5-3-codex",
    command: "ncodex",
    mode: "Proxied",
    note: "OpenAI Responses API translated to Nebius.",
    logo: "/chatgpt-icon.png",
  },
  {
    name: "OpenCode",
    tutorial: "qwen-3-8-opencode",
    command: "nopencode",
    mode: "Spawned",
    note: "Nebius wired in as an OpenAI-compatible provider.",
    logo: <OpenCodeMark />,
  },
  {
    name: "Pi Code",
    tutorial: "minimax-m3-pi",
    command: "npi",
    mode: "Spawned",
    note: "Custom Nebius provider in a temporary config directory.",
    logo: <PiMark />,
  },
  {
    name: "Prime Agent",
    tutorial: "deepseek-v4-flash-prime-agent",
    command: "nprime",
    mode: "Spawned",
    note: "PrimeIntellect's RLM agent on Nebius models.",
    logo: <PrimeMark />,
  },
  {
    name: "Hermes Agent",
    tutorial: "kimi-k3-hermes-agent",
    command: "nhermes",
    mode: "Spawned",
    note: "Nous Research's agent, isolated home overlay.",
    logo: "/hermes-icon.png",
  },
  {
    name: "DeepSeek Harness",
    tutorial: "deepseek-v4-pro-deepseek-harness",
    command: "ndeepseek",
    mode: "Spawned",
    note: "DeepSeek's web profile with Nebius layered in.",
    logo: <DeepSeekMark />,
  },
  {
    name: "Grok Build",
    tutorial: "kimi-k3-grok-build",
    command: "nconnect grok",
    mode: "Spawned",
    note: "xAI's terminal harness; your key never reaches api.x.ai.",
    logo: <GrokMark />,
  },
  {
    name: "Unreal Agent",
    tutorial: "kimi-k3-1-pro-unreal-agent",
    command: "nunreal",
    mode: "Proxied",
    note: "Unreal Labs' async-first runner; its Responses API traffic translated to Nebius.",
    logo: "/unreal-icon.png",
  },
  {
    name: "Cursor",
    command: "",
    mode: "Editor",
    note: "Native Nebius configuration.",
    logo: "/logos/cursor.png",
  },
  {
    name: "Antigravity IDE",
    command: "",
    mode: "Editor",
    note: "Native Nebius configuration.",
    logo: "/logos/antigravity.png",
  },
];

export const models: Array<{
  name: string;
  id: string;
  bestFor: string;
  context: string;
  vision: boolean;
  isDefault?: boolean;
  logo: ReactNode;
}> = siteModels.map((m) => ({
  name: m.name,
  id: m.id,
  bestFor: m.bestFor,
  context: m.context,
  vision: m.vision,
  isDefault: m.id === defaultModelId,
  logo: logoOf(m.id),
}));
