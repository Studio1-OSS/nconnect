import os from "node:os";
import { ALL_HARNESSES, HARNESS_LABEL, type HarnessId } from "../harness.js";
import { loadHarness, isHarnessImplemented } from "../harness-registry.js";
import { detectInstalledHarness, ensureBinDirOnPath, missingHarnessMessage } from "../detect.js";
import { resolveClaudeModel } from "../claude/defaults.js";
import {
  activeCatalogSource,
  catalogKeyRejected,
  initModelCatalog,
} from "../model-catalog-init.js";
import type { HarnessContext, HarnessResult } from "../harness-types.js";

export async function dispatchHarnessCommand(
  harnessName: string | undefined,
  verb: string | undefined,
  flags: Partial<HarnessContext>,
): Promise<void> {
  if (!isKnownHarness(harnessName)) {
    throw new Error(
      `Unknown harness "${harnessName}". Expected one of: ${ALL_HARNESSES.join(", ")}`,
    );
  }
  if (!isHarnessImplemented(harnessName)) {
    throw new Error(
      `${HARNESS_LABEL[harnessName]} support isn't built yet (coming in a later phase - it needs a local translation proxy).`,
    );
  }
  const harnessModule = await loadHarness(harnessName);
  if (verb !== undefined && verb !== "run") {
    throw new Error(`Unknown command "${harnessName} ${verb}". Expected: run.`);
  }
  if (!detectInstalledHarness(harnessName).installed) {
    // Offer to run the vendor install command rather than only printing it.
    // Declines (and non-interactive runs) fall through to the usual message.
    const { ensureHarnessInstalled } = await import("../install-harness.js");
    if (!(await ensureHarnessInstalled(harnessName))) {
      throw new Error(missingHarnessMessage(harnessName));
    }
  }

  const { path: binPath } = detectInstalledHarness(harnessName);
  if (binPath) {
    ensureBinDirOnPath(binPath);
  }

  const ctx = { home: os.homedir(), ...flags };
  // Refresh the live Nebius catalog before spawning so model resolution, the
  // Claude model-menu env, and the OpenCode/Pi generated configs reflect what
  // Nebius serves. Best-effort; falls back to the bundled snapshot.
  await initModelCatalog({
    home: ctx.home,
    ...(flags.apiKey ? { apiKey: flags.apiKey } : {}),
  });
  assertLaunchable(flags.main);
  const result = await harnessModule.run(ctx);
  renderResult(result, flags);
}

/**
 * Stop before launching when the agent could only fail or run on the wrong
 * model: Nebius refused the key, or the model asked for cannot be found.
 */
function assertLaunchable(model: string | undefined): void {
  if (catalogKeyRejected()) {
    throw new Error(
      "Nebius rejected your API key. Run `nconnect configure` to enter a new one, " +
        "or pass a working key with --api-key.",
    );
  }
  if (!model || activeCatalogSource() !== "bundled") {
    return;
  }
  try {
    resolveClaudeModel(model);
  } catch {
    // Only the short list shipped with this release is loaded, so the model may
    // well exist. Say what went wrong rather than calling it unsupported.
    throw new Error(
      `Could not load the model list from Nebius, so "${model}" could not be found. ` +
        "Check your connection and try again.",
    );
  }
}

function isKnownHarness(value: string | undefined): value is HarnessId {
  return value !== undefined && (ALL_HARNESSES as readonly string[]).includes(value);
}

function renderResult(result: HarnessResult, flags: Partial<HarnessContext>): void {
  if (!result) {
    return;
  }
  if (result.message) {
    console.log(result.message);
  }
  if (result.payload) {
    if (flags.json) {
      console.log(JSON.stringify(result.payload, null, 2));
    } else {
      for (const [key, value] of Object.entries(result.payload)) {
        console.log(`${key}: ${value ?? "(unset)"}`);
      }
    }
  }
}
