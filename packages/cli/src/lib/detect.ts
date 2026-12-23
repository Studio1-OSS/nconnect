import { spawnSync } from "node:child_process";
import { accessSync, constants, statSync } from "node:fs";
import os from "node:os";
import { delimiter, dirname, join } from "node:path";
import {
  ALL_HARNESSES,
  HARNESS_BIN,
  HARNESS_INSTALL,
  HARNESS_LABEL,
  harnessBinDirs,
  type HarnessId,
} from "./harness.js";

export type HarnessDetection = {
  installed: boolean;
  path: string | null;
};

/**
 * Resolve a binary's absolute path via the OS's own lookup (`which` on
 * POSIX, `where` on Windows) rather than re-implementing PATH search -
 * matches exactly what the shell would find.
 */
function resolveBinPath(bin: string): string | null {
  const isWindows = process.platform === "win32";
  const result = spawnSync(isWindows ? "where" : "which", [bin], { encoding: "utf8" });
  if (result.status !== 0) {
    return null;
  }
  const path = result.stdout.trim().split("\n")[0]?.trim();
  return path || null;
}

function isExecutableFile(file: string): boolean {
  try {
    accessSync(file, constants.X_OK);
    return statSync(file).isFile();
  } catch {
    return false;
  }
}

/** The harness binary: on PATH, else where its own installer puts it. */
function resolveHarnessPath(harness: HarnessId): string | null {
  const bin = HARNESS_BIN[harness];
  const onPath = resolveBinPath(bin);
  if (onPath) {
    return onPath;
  }
  const candidates = harnessBinDirs(harness, os.homedir()).map((dir) => join(dir, bin));
  return candidates.find(isExecutableFile) ?? null;
}

/**
 * Harnesses are launched by name, so a binary found outside PATH needs its
 * directory added for this process. Appended, never prepended, so it cannot
 * shadow anything already on PATH.
 */
export function ensureBinDirOnPath(binPath: string, env: NodeJS.ProcessEnv = process.env): void {
  const dir = dirname(binPath);
  const entries = (env.PATH ?? "").split(delimiter).filter(Boolean);
  if (!entries.includes(dir)) {
    env.PATH = [...entries, dir].join(delimiter);
  }
}

export type InstallPlan = {
  /** The command to run, or null when a prerequisite is missing. */
  command: string | null;
  url: string;
};

/** Tools the install commands start with, and where to get them. */
const PREREQUISITES: Record<string, string> = {
  npm: "Node.js, which includes npm (https://nodejs.org)",
  go: "Go (https://go.dev/dl)",
};

/** How to install a harness on this machine, given which tools it has. */
export function installPlan(
  harness: HarnessId,
  hasTool: (tool: string) => boolean = (tool) => resolveBinPath(tool) !== null,
): InstallPlan {
  const { command, url, withoutNpm } = HARNESS_INSTALL[harness];
  const tool = command.split(" ")[0]!;
  if (!(tool in PREREQUISITES) || hasTool(tool)) {
    return { command, url };
  }
  return { command: withoutNpm ?? null, url };
}

export function detectInstalledHarnesses(
  harnesses: readonly HarnessId[] = ALL_HARNESSES,
): Record<HarnessId, HarnessDetection> {
  const result = {} as Record<HarnessId, HarnessDetection>;
  for (const harness of harnesses) {
    const path = resolveHarnessPath(harness);
    result[harness] = { installed: Boolean(path), path };
  }
  return result;
}

export function detectInstalledHarness(harness: HarnessId): HarnessDetection {
  const path = resolveHarnessPath(harness);
  return { installed: Boolean(path), path };
}

export function missingHarnessMessage(
  harness: HarnessId,
  install: InstallPlan = installPlan(harness),
): string {
  const full = HARNESS_INSTALL[harness].command;
  return [
    `${HARNESS_LABEL[harness]} is not installed or "${HARNESS_BIN[harness]}" is not on PATH.`,
    install.command
      ? `Install it with: ${install.command}`
      : `First install ${PREREQUISITES[full.split(" ")[0]!]}, then run: ${full}`,
    `Docs: ${install.url}`,
    `Then re-run: nconnect ${harness}`,
  ].join("\n");
}
