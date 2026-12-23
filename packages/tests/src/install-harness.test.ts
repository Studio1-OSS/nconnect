import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";
import { ensureHarnessInstalled } from "../../cli/src/lib/install-harness.js";
import {
  detectInstalledHarness,
  ensureBinDirOnPath,
  installPlan,
  missingHarnessMessage,
} from "../../cli/src/lib/detect.js";
import { ALL_HARNESSES, HARNESS } from "../../cli/src/lib/harness.js";

const NOT_INSTALLED = { installed: false } as ReturnType<
  typeof import("../../cli/src/lib/detect.js").detectInstalledHarness
>;
const INSTALLED = { installed: true } as typeof NOT_INSTALLED;

describe("ensureHarnessInstalled", () => {
  test("no prompt and no install when the harness is already present", async () => {
    let prompted = false;
    let ran = false;
    const ok = await ensureHarnessInstalled(HARNESS.PI, {
      detect: () => INSTALLED,
      confirm: async () => {
        prompted = true;
        return true;
      },
      run: async () => {
        ran = true;
        return 0;
      },
    });
    expect(ok).toBe(true);
    expect(prompted).toBe(false);
    expect(ran).toBe(false);
  });

  // These installers are third-party `curl | bash` pipelines. Running one
  // without explicit consent would be executing remote code on the user's
  // machine unprompted.
  test("declining means nothing is executed", async () => {
    let ran = false;
    const ok = await ensureHarnessInstalled(HARNESS.HERMES, {
      detect: () => NOT_INSTALLED,
      confirm: async () => false,
      run: async () => {
        ran = true;
        return 0;
      },
    });
    expect(ok).toBe(false);
    expect(ran).toBe(false);
  });

  test("the prompt shows the exact command that will run", async () => {
    let question = "";
    await ensureHarnessInstalled(HARNESS.DEEPSEEK, {
      detect: () => NOT_INSTALLED,
      plan: (harness) => installPlan(harness, () => true),
      confirm: async (q) => {
        question = q;
        return false;
      },
      run: async () => 0,
    });
    expect(question).toContain("npm install -g @deepseek-ai/dsh");
    expect(question).toContain("DeepSeek Harness");
  });

  test("accepting runs the install and re-detects afterwards", async () => {
    let ran = "";
    let detectCalls = 0;
    const ok = await ensureHarnessInstalled(HARNESS.GROK, {
      detect: () => {
        detectCalls += 1;
        // absent on the first check, present after the install
        return detectCalls === 1 ? NOT_INSTALLED : INSTALLED;
      },
      confirm: async () => true,
      run: async (command) => {
        ran = command;
        return 0;
      },
    });
    expect(ok).toBe(true);
    expect(ran).toContain("x.ai/cli/install.sh");
    expect(detectCalls).toBe(2);
  });

  test("a failed install reports false without claiming success", async () => {
    const ok = await ensureHarnessInstalled(HARNESS.GROK, {
      detect: () => NOT_INSTALLED,
      confirm: async () => true,
      run: async () => 1,
    });
    expect(ok).toBe(false);
  });

  // Some installers put the binary somewhere not yet on this process's PATH.
  // Exit code 0 alone must not be treated as "ready to launch".
  test("install exits 0 but binary still missing -> not ready", async () => {
    const ok = await ensureHarnessInstalled(HARNESS.HERMES, {
      detect: () => NOT_INSTALLED,
      confirm: async () => true,
      run: async () => 0,
    });
    expect(ok).toBe(false);
  });
});

describe("install command for this machine", () => {
  const withNpm = () => true;
  const bare = () => false;

  // npm 12 skips install scripts that are not allowed by name, and these two
  // download their native binary in one.
  test("Claude Code and OpenCode allow their own install script", () => {
    expect(installPlan(HARNESS.CLAUDE, withNpm).command).toContain(
      "--allow-scripts=@anthropic-ai/claude-code ",
    );
    expect(installPlan(HARNESS.OPENCODE, withNpm).command).toContain(
      "--allow-scripts=opencode-ai ",
    );
  });

  test("without npm, no offered command uses npm", () => {
    for (const harness of ALL_HARNESSES) {
      expect(installPlan(harness, bare).command ?? "").not.toMatch(/^(npm|go) /);
    }
    for (const harness of [HARNESS.CLAUDE, HARNESS.CODEX, HARNESS.OPENCODE]) {
      expect(installPlan(harness, bare).command).toMatch(/^curl -fsSL https:/);
    }
  });

  test("a missing prerequisite is named instead of offering a command that cannot work", async () => {
    let prompted = false;
    const plan = installPlan(HARNESS.PI, bare);
    expect(plan.command).toBeNull();
    const ok = await ensureHarnessInstalled(HARNESS.PI, {
      detect: () => NOT_INSTALLED,
      plan: () => plan,
      confirm: async () => (prompted = true),
      run: async () => 0,
    });
    expect(ok).toBe(false);
    expect(prompted).toBe(false);
    expect(missingHarnessMessage(HARNESS.PI, plan)).toContain("https://nodejs.org");
    expect(missingHarnessMessage(HARNESS.UNREAL, installPlan(HARNESS.UNREAL, bare))).toContain(
      "https://go.dev/dl",
    );
  });
});

describe("a harness installed outside PATH", () => {
  afterEach(() => vi.unstubAllEnvs());

  test("is found where its installer puts it, and its directory added last", () => {
    const home = mkdtempSync(path.join(tmpdir(), "nconnect-gobin-"));
    try {
      const gobin = path.join(home, "go", "bin");
      const binary = path.join(gobin, "unreal-agent-runner");
      mkdirSync(gobin, { recursive: true });
      writeFileSync(binary, "#!/bin/sh\n");
      vi.stubEnv("HOME", home);
      vi.stubEnv("PATH", "/usr/bin:/bin");
      vi.stubEnv("GOBIN", "");
      vi.stubEnv("GOPATH", "");

      chmodSync(binary, 0o644);
      expect(detectInstalledHarness(HARNESS.UNREAL).installed).toBe(false);
      chmodSync(binary, 0o755);
      expect(detectInstalledHarness(HARNESS.UNREAL)).toEqual({ installed: true, path: binary });

      ensureBinDirOnPath(binary);
      ensureBinDirOnPath(binary);
      expect(process.env.PATH).toBe(`/usr/bin:/bin:${gobin}`);
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });
});
