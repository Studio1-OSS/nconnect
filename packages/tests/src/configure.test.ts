import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import * as clack from "@clack/prompts";

vi.mock("@clack/prompts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@clack/prompts")>()),
  password: vi.fn(),
}));

import { runConfigure } from "../../cli/src/lib/commands/global.js";
import {
  readGlobalConfig,
  resolveStoredTavilyApiKey,
  setGlobalApiKey,
} from "../../cli/src/lib/global-config.js";

const temporaryHomes: string[] = [];

/** Nebius answers 401 for these keys and 200 for any other. */
const rejectedKeys = new Set<string>();

beforeEach(() => {
  rejectedKeys.clear();
  vi.stubGlobal("fetch", async (_url: string, init: { headers: { Authorization: string } }) => {
    const key = init.headers.Authorization.replace("Bearer ", "");
    return new Response("{}", { status: rejectedKeys.has(key) ? 401 : 200 });
  });
});

afterEach(async () => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  await Promise.all(
    temporaryHomes.splice(0).map((home) => rm(home, { recursive: true, force: true })),
  );
});

describe("nconnect configure", () => {
  test("requires a Nebius key and allows an untouched Tavily prompt to be skipped", async () => {
    const home = await mkdtemp(path.join(os.tmpdir(), "nconnect-configure-"));
    temporaryHomes.push(home);
    vi.stubEnv("NEBIUS_API_KEY", "");
    vi.stubEnv("TAVILY_API_KEY", "");
    vi.mocked(clack.password).mockResolvedValueOnce(" nebius-test-key ").mockResolvedValueOnce("");

    expect(await runConfigure(home)).toBe(true);
    const validate = vi.mocked(clack.password).mock.calls[0][0].validate!;
    expect(validate("")).toBe("An API key is required");
    expect(validate("   ")).toBe("An API key is required");
    expect(validate("test-key")).toBeUndefined();
    const config = await readGlobalConfig(home);
    expect(config.apiKey).toBe("nebius-test-key");
    expect(config.tavilyApiKey || "").toBe("");
  });

  test("cancels before saving credentials", async () => {
    const home = await mkdtemp(path.join(os.tmpdir(), "nconnect-configure-"));
    temporaryHomes.push(home);
    vi.stubEnv("NEBIUS_API_KEY", "");
    vi.stubEnv("TAVILY_API_KEY", "");
    vi.mocked(clack.password).mockResolvedValueOnce(Symbol.for("clack:cancel"));
    const cancel = vi.spyOn(clack, "isCancel").mockReturnValueOnce(true);
    expect(await runConfigure(home)).toBe(false);
    expect((await readGlobalConfig(home)).apiKey).toBe("");
    cancel.mockRestore();
  });

  test("persists an Exa key across a cold start even when configure reads it from the environment", async () => {
    const home = await mkdtemp(path.join(os.tmpdir(), "nconnect-configure-"));
    temporaryHomes.push(home);
    vi.stubEnv("NEBIUS_API_KEY", "nebius-test-key");
    vi.stubEnv("TAVILY_API_KEY", "exa-test-key");

    await runConfigure(home);

    vi.stubEnv("TAVILY_API_KEY", "");
    const stored = (await readGlobalConfig(home)).tavilyApiKey;

    expect(stored).toBe("exa-test-key");
    expect(resolveStoredTavilyApiKey(stored)).toBe("exa-test-key");
  });

  test("asks again when Nebius rejects the key, and saves only the working one", async () => {
    const home = await mkdtemp(path.join(os.tmpdir(), "nconnect-configure-"));
    temporaryHomes.push(home);
    vi.stubEnv("NEBIUS_API_KEY", "");
    vi.stubEnv("TAVILY_API_KEY", "");
    rejectedKeys.add("mistyped");
    vi.mocked(clack.password)
      .mockResolvedValueOnce("mistyped")
      .mockResolvedValueOnce("working")
      .mockResolvedValueOnce("");

    expect(await runConfigure(home)).toBe(true);
    expect((await readGlobalConfig(home)).apiKey).toBe("working");
  });

  test("replaces a saved key that Nebius no longer accepts", async () => {
    const home = await mkdtemp(path.join(os.tmpdir(), "nconnect-configure-"));
    temporaryHomes.push(home);
    vi.stubEnv("NEBIUS_API_KEY", "");
    vi.stubEnv("TAVILY_API_KEY", "");
    await setGlobalApiKey(home, "revoked");
    rejectedKeys.add("revoked");
    vi.mocked(clack.password).mockResolvedValueOnce("working").mockResolvedValueOnce("");

    expect(await runConfigure(home)).toBe(true);
    expect((await readGlobalConfig(home)).apiKey).toBe("working");
  });

  test("saves the key when Nebius cannot be reached to check it", async () => {
    const home = await mkdtemp(path.join(os.tmpdir(), "nconnect-configure-"));
    temporaryHomes.push(home);
    vi.stubEnv("NEBIUS_API_KEY", "");
    vi.stubEnv("TAVILY_API_KEY", "");
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("fetch failed");
    });
    vi.mocked(clack.password).mockResolvedValueOnce("offline-key").mockResolvedValueOnce("");

    expect(await runConfigure(home)).toBe(true);
    expect((await readGlobalConfig(home)).apiKey).toBe("offline-key");
  });
});
