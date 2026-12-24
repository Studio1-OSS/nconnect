import { delimiter, join } from "node:path";

export const HARNESS = {
  CLAUDE: "claude",
  CODEX: "codex",
  DEEPSEEK: "deepseek",
  GROK: "grok",
  HERMES: "hermes",
  OPENCODE: "opencode",
  PI: "pi",
  PRIME: "prime",
  UNREAL: "unreal",
} as const;

export type HarnessId = (typeof HARNESS)[keyof typeof HARNESS];

export const ALL_HARNESSES = [
  HARNESS.CLAUDE,
  HARNESS.CODEX,
  HARNESS.DEEPSEEK,
  HARNESS.GROK,
  HARNESS.HERMES,
  HARNESS.OPENCODE,
  HARNESS.PI,
  HARNESS.PRIME,
  HARNESS.UNREAL,
] as const;

// The CLI binary each harness ships, used for `which`-based detection.
export const HARNESS_BIN: Record<HarnessId, string> = {
  [HARNESS.CLAUDE]: "claude",
  [HARNESS.CODEX]: "codex",
  [HARNESS.DEEPSEEK]: "dsh",
  [HARNESS.GROK]: "grok",
  [HARNESS.HERMES]: "hermes",
  [HARNESS.OPENCODE]: "opencode",
  [HARNESS.PI]: "pi",
  [HARNESS.PRIME]: "prime-agent",
  [HARNESS.UNREAL]: "unreal-agent-runner",
};

export const HARNESS_LABEL: Record<HarnessId, string> = {
  [HARNESS.CLAUDE]: "Claude Code",
  [HARNESS.CODEX]: "Codex",
  [HARNESS.DEEPSEEK]: "DeepSeek Harness (alpha)",
  [HARNESS.GROK]: "Grok Build",
  [HARNESS.HERMES]: "Hermes Agent",
  [HARNESS.OPENCODE]: "OpenCode",
  [HARNESS.PI]: "Pi Code",
  [HARNESS.PRIME]: "Prime Agent",
  [HARNESS.UNREAL]: "Unreal Agent",
};

/**
 * Harnesses with no short alias. Grok Build's would be `ngrok`, which is the
 * ngrok tunnel tool: our bin dir comes first on PATH, so it would hide it.
 */
const NO_ALIAS: ReadonlySet<HarnessId> = new Set([HARNESS.GROK]);

/** The short alias the installer creates for a harness (`nclaude`), or null. */
export function harnessAlias(harness: HarnessId): string | null {
  return NO_ALIAS.has(harness) ? null : `n${harness}`;
}

/** Aliases earlier releases installed and this one removes wherever it finds ours. */
export const RETIRED_ALIASES: ReadonlyArray<{ name: string; harness: HarnessId }> = [
  { name: "ngrok", harness: HARNESS.GROK },
];

export type HarnessInstall = {
  command: string;
  url: string;
  /** Vendor installer to use when `command` needs npm and npm is missing. */
  withoutNpm?: string;
};

// npm 12 skips packages' install scripts unless they are allowed by name. Claude
// Code and OpenCode fetch their native binary in one, so without
// `--allow-scripts` the install "succeeds" and leaves a command that cannot run.
export const HARNESS_INSTALL: Record<HarnessId, HarnessInstall> = {
  [HARNESS.CLAUDE]: {
    command: "npm install -g --allow-scripts=@anthropic-ai/claude-code @anthropic-ai/claude-code",
    withoutNpm: "curl -fsSL https://claude.ai/install.sh | bash",
    url: "https://docs.anthropic.com/en/docs/claude-code/setup",
  },
  [HARNESS.CODEX]: {
    command: "npm install -g @openai/codex",
    withoutNpm: "curl -fsSL https://chatgpt.com/codex/install.sh | CODEX_NON_INTERACTIVE=1 sh",
    url: "https://github.com/openai/codex",
  },
  [HARNESS.DEEPSEEK]: {
    command: "npm install -g @deepseek-ai/dsh",
    url: "https://github.com/deepseek-ai/deepseek-harness",
  },
  [HARNESS.GROK]: {
    command: "curl -fsSL https://x.ai/cli/install.sh | bash",
    url: "https://github.com/xai-org/grok-build",
  },
  [HARNESS.HERMES]: {
    command: "curl -fsSL https://hermes-agent.nousresearch.com/install.sh | bash",
    url: "https://hermes-agent.nousresearch.com/docs/",
  },
  [HARNESS.OPENCODE]: {
    command: "npm install -g --allow-scripts=opencode-ai opencode-ai@latest",
    withoutNpm: "curl -fsSL https://opencode.ai/install | bash",
    url: "https://github.com/anomalyco/opencode",
  },
  [HARNESS.PI]: {
    command: "npm install -g --ignore-scripts @earendil-works/pi-coding-agent",
    url: "https://pi.dev/docs/latest/quickstart",
  },
  [HARNESS.PRIME]: {
    command: "curl -fsSL https://app.primeintellect.ai/prime-agent/install.sh | sh",
    url: "https://github.com/PrimeIntellect-ai/prime-agent",
  },
  [HARNESS.UNREAL]: {
    // Needs Go 1.27+; prebuilt darwin/linux binaries are on the releases page.
    command: "go install github.com/unreallabsai/unreal-agent/cmd/unreal-agent-runner@latest",
    url: "https://github.com/unreallabsai/unreal-agent/releases",
  },
};

/**
 * Where each vendor installer puts its binary when that directory may not be on
 * PATH yet: the installers edit shell profiles, which a running shell has not
 * re-read, and `go install` never touches PATH at all.
 */
export function harnessBinDirs(
  harness: HarnessId,
  home: string,
  env: NodeJS.ProcessEnv = process.env,
): string[] {
  switch (harness) {
    case HARNESS.CLAUDE:
    case HARNESS.CODEX:
    case HARNESS.HERMES:
    case HARNESS.PRIME:
      return [join(home, ".local", "bin")];
    case HARNESS.GROK:
      return [join(home, ".grok", "bin")];
    case HARNESS.OPENCODE:
      return [join(home, ".opencode", "bin")];
    case HARNESS.UNREAL: {
      const gopaths = env.GOPATH?.split(delimiter).filter(Boolean) ?? [];
      return [
        ...(env.GOBIN ? [env.GOBIN] : []),
        ...gopaths.map((dir) => join(dir, "bin")),
        join(home, "go", "bin"),
      ];
    }
    default:
      return [];
  }
}
