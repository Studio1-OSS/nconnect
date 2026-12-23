import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { applyCatalog, SNAPSHOT_CATALOG } from "@nconnect/models";
import { ALL_HARNESSES, HARNESS, HARNESS_BIN } from "../../cli/src/lib/harness.js";

const cliBin = fileURLToPath(new URL("../../cli/dist/bin/nconnect.js", import.meta.url));
const LIVE_ONLY = "lab/live-only-model";

let home: string;

beforeEach(() => {
  home = mkdtempSync(path.join(tmpdir(), "nconnect-launch-"));
  const bin = path.join(home, "bin");
  mkdirSync(bin);
  // Every agent is "installed"; none of these tests may reach one.
  for (const name of Object.values(HARNESS_BIN)) {
    writeFileSync(path.join(bin, name), "#!/bin/sh\necho AGENT-LAUNCHED\n");
    chmodSync(path.join(bin, name), 0o755);
  }
  vi.stubEnv("HOME", home);
  vi.stubEnv("NEBIUS_API_KEY", "test-key");
  vi.stubEnv("NEBIUS_BASE_URL", "");
  vi.stubEnv("NCONNECT_MODELS_DEV", "off");
  vi.stubEnv("PATH", `${bin}:${process.env.PATH}`);
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  applyCatalog(SNAPSHOT_CATALOG);
  rmSync(home, { recursive: true, force: true });
});

const catalogResponse = () =>
  new Response(
    JSON.stringify({
      data: [
        {
          id: LIVE_ONLY,
          name: LIVE_ONLY,
          context_length: 262_144,
          architecture: { modality: "text->text" },
          pricing: { prompt: "0.0000001", completion: "0.0000002" },
          supported_features: ["tools"],
        },
      ],
    }),
  );

const offline = async (): Promise<Response> => {
  throw new TypeError("fetch failed");
};

// Fresh modules each time: the catalog loads once per process.
async function launch(harness: string, main?: string): Promise<void> {
  const { dispatchHarnessCommand } = await import("../../cli/src/lib/commands/harness.js");
  await dispatchHarnessCommand(harness, undefined, main ? { main } : {});
}

async function loadCatalog() {
  const catalog = await import("../../cli/src/lib/model-catalog-init.js");
  await catalog.initModelCatalog({ home });
  return catalog;
}

describe("checks before an agent launches", () => {
  test.each([HARNESS.CLAUDE, HARNESS.OPENCODE, HARNESS.PI])(
    "%s stops on a key Nebius rejects",
    async (harness) => {
      vi.stubGlobal("fetch", async () => new Response("{}", { status: 401 }));
      await expect(launch(harness)).rejects.toThrow(/rejected your API key.*nconnect configure/);
    },
  );

  test("a 401 is not held against the key of a custom endpoint", async () => {
    vi.stubEnv("NEBIUS_BASE_URL", "https://gateway.test/v1");
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 401 }));
    expect((await loadCatalog()).catalogKeyRejected()).toBe(false);
  });

  // Claude and OpenCode used to launch anyway: Claude on the default model.
  test.each([HARNESS.CLAUDE, HARNESS.CODEX, HARNESS.OPENCODE])(
    "%s refuses a model that does not exist",
    async (harness) => {
      vi.stubGlobal("fetch", async () => catalogResponse());
      await expect(launch(harness, "lab/typo")).rejects.toThrow(/Unsupported .*"lab\/typo"/);
    },
  );

  test("says the model list did not load instead of calling the model unsupported", async () => {
    vi.stubGlobal("fetch", offline);
    await expect(launch(HARNESS.CLAUDE, LIVE_ONLY)).rejects.toThrow(
      /Could not load the model list/,
    );
  });
});

describe("loading the live model list", () => {
  test("a first launch tries again when the first request fails", async () => {
    const fetchMock = vi
      .fn<() => Promise<Response>>()
      .mockImplementationOnce(offline)
      .mockImplementation(async () => catalogResponse());
    vi.stubGlobal("fetch", fetchMock);
    expect((await loadCatalog()).activeCatalogSource()).toBe("live");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  test("a failed refresh keeps using the cached list", async () => {
    mkdirSync(path.join(home, ".nconnect"));
    writeFileSync(
      path.join(home, ".nconnect", "model-catalog.json"),
      JSON.stringify({
        fetchedAt: 0,
        baseUrl: "https://api.tokenfactory.nebius.com/v1",
        models: [{ id: LIVE_ONLY, name: LIVE_ONLY, context_length: 262_144 }],
      }),
    );
    vi.stubGlobal("fetch", offline);
    expect((await loadCatalog()).activeCatalogSource()).toBe("cache");
  });
});

// Only some agents asked for a key; the rest failed inside the agent launcher,
// whose message ("Pass --api-key...") never mentions `nconnect configure`.
test.each(ALL_HARNESSES)("%s goes through first-run key setup", (harness) => {
  const { NEBIUS_API_KEY: _key, ...env } = process.env;
  const result = spawnSync(process.execPath, [cliBin, harness], {
    cwd: home,
    env,
    encoding: "utf8",
    input: "",
  });
  expect(result.stderr).toContain("Run `nconnect configure` or set NEBIUS_API_KEY");
  expect(result.stdout).not.toContain("AGENT-LAUNCHED");
  expect(result.status).toBe(1);
});
