import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import {
  applyLegacyEnv,
  isGeneratedWrapper,
  legacyMigrationNotice,
  migrateLegacyInstall,
} from "../../cli/src/lib/legacy-migration.js";

describe("legacy env fallback", () => {
  test("maps NEBIUSRELAY_* to NCONNECT_* only when the new name is unset", () => {
    const env: NodeJS.ProcessEnv = {
      NEBIUSRELAY_PORT: "7999",
      NEBIUSRELAY_DEBUG: "1",
      NCONNECT_DEBUG: "0",
      PATH: "/usr/bin",
    };
    expect(applyLegacyEnv(env)).toEqual(["NCONNECT_PORT"]);
    expect(env.NCONNECT_PORT).toBe("7999");
    expect(env.NCONNECT_DEBUG).toBe("0");
  });
});

describe("legacy install migration", () => {
  const dirs: string[] = [];
  const makeHome = () => {
    const home = mkdtempSync(path.join(tmpdir(), "nconnect-migrate-"));
    dirs.push(home);
    return home;
  };
  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  function legacyInstall(home: string) {
    const legacy = path.join(home, ".nebiusrelay");
    mkdirSync(path.join(legacy, "bin"), { recursive: true });
    mkdirSync(path.join(legacy, "prime-agent"), { recursive: true });
    writeFileSync(path.join(legacy, "config.json"), '{"apiKey":"k"}');
    writeFileSync(path.join(legacy, "preferences.json"), "{}");
    writeFileSync(path.join(legacy, "prime-agent", "models.json"), "[]");
    const bundle = path.join(legacy, "bin", "nebiusrelay.js");
    writeFileSync(bundle, "// new code, downloaded over the old bundle\n");
    writeFileSync(
      path.join(legacy, "bin", "nebiusrelay"),
      `#!/usr/bin/env sh\nexec bun "${bundle}" "$@"\n`,
    );
    writeFileSync(
      path.join(legacy, "bin", "nclaude"),
      `#!/usr/bin/env sh\nexec bun "${bundle}" claude "$@"\n`,
    );
    writeFileSync(path.join(legacy, "bin", "ncodex"), "#!/bin/sh\necho custom\n");
    return { legacy, bundle };
  }

  test("does nothing without a legacy install", async () => {
    const home = makeHome();
    const env = { NCONNECT_HOME: path.join(home, ".nconnect") };
    expect(await migrateLegacyInstall({ home, env, argv1: undefined })).toBeUndefined();
  });

  test("copies state, installs the bundle, rewrites our wrappers, runs once", async () => {
    const home = makeHome();
    const { legacy, bundle } = legacyInstall(home);
    const newHome = path.join(home, ".nconnect");
    const env = { NCONNECT_HOME: newHome };
    let serviceCalls = 0;
    const result = await migrateLegacyInstall({
      home,
      env,
      argv1: bundle,
      stopLegacyService: async () => {
        serviceCalls += 1;
        return true;
      },
    });
    expect(result).toBeDefined();
    expect(result!.copied).toEqual(["config.json", "preferences.json", "prime-agent/"]);
    expect(readFileSync(path.join(newHome, "config.json"), "utf8")).toBe('{"apiKey":"k"}');
    expect(result!.installedBundle).toBe(true);
    const newBundle = path.join(newHome, "bin", "nconnect.js");
    expect(existsSync(newBundle)).toBe(true);
    expect(existsSync(path.join(newHome, "bin", "nconnect"))).toBe(true);
    expect(existsSync(path.join(newHome, "bin", "nunreal"))).toBe(true);
    // Our old wrappers now exec the new bundle; the customized one is untouched.
    expect(result!.rewroteWrappers).toEqual(["nebiusrelay", "nclaude"]);
    expect(readFileSync(path.join(legacy, "bin", "nclaude"), "utf8")).toContain(
      `exec bun "${newBundle}" claude`,
    );
    expect(readFileSync(path.join(legacy, "bin", "ncodex"), "utf8")).toBe(
      "#!/bin/sh\necho custom\n",
    );
    expect(result!.removedService).toBe(true);
    expect(serviceCalls).toBe(1);
    expect(legacyMigrationNotice(result!)).toContain("nebiusrelay is now NConnect");

    // Second run is a no-op.
    expect(await migrateLegacyInstall({ home, env, argv1: bundle })).toBeUndefined();
  });

  test("never overwrites state the new home already has", async () => {
    const home = makeHome();
    const { bundle } = legacyInstall(home);
    const newHome = path.join(home, ".nconnect");
    mkdirSync(newHome, { recursive: true });
    writeFileSync(path.join(newHome, "config.json"), '{"apiKey":"newer"}');
    const result = await migrateLegacyInstall({
      home,
      env: { NCONNECT_HOME: newHome },
      argv1: bundle,
      stopLegacyService: async () => false,
    });
    expect(result!.copied).not.toContain("config.json");
    expect(readFileSync(path.join(newHome, "config.json"), "utf8")).toBe('{"apiKey":"newer"}');
  });

  test("finishes the install on a later run when the marker was written by a non-legacy process", async () => {
    const home = makeHome();
    const { legacy, bundle } = legacyInstall(home);
    const newHome = path.join(home, ".nconnect");
    // First run from a dev build: state copied, marker written, but no
    // install/rewrite possible because the process is not the legacy bundle.
    const first = await migrateLegacyInstall({
      home,
      env: { NCONNECT_HOME: newHome },
      argv1: "/repo/packages/cli/dist/bin/nconnect.js",
      stopLegacyService: async () => false,
    });
    expect(first!.copied).toContain("config.json");
    expect(first!.installedBundle).toBe(false);
    expect(first!.rewroteWrappers).toEqual([]);
    expect(readFileSync(path.join(legacy, "bin", "nclaude"), "utf8")).toContain("nebiusrelay.js");

    // Later run from the (updated) legacy bundle: install + rewrite happen now.
    const later = await migrateLegacyInstall({
      home,
      env: { NCONNECT_HOME: newHome },
      argv1: bundle,
      // The service step repeats until it succeeds; here there is nothing to do.
      stopLegacyService: async () => false,
    });
    expect(later!.installedBundle).toBe(true);
    expect(later!.rewroteWrappers).toEqual(["nebiusrelay", "nclaude"]);
    expect(later!.copied).toEqual([]);
    expect(readFileSync(path.join(legacy, "bin", "nclaude"), "utf8")).toContain(
      path.join(newHome, "bin", "nconnect.js"),
    );
    // And after that, silence.
    expect(
      await migrateLegacyInstall({ home, env: { NCONNECT_HOME: newHome }, argv1: bundle }),
    ).toBeUndefined();
  });

  test("repoints PATH links that still target an older install's bin dir", async () => {
    const home = makeHome();
    const { bundle } = legacyInstall(home);
    const newHome = path.join(home, ".nconnect");
    // A previous generation (nebiuslink) linked into a dir that is first on PATH.
    const oldBin = path.join(home, ".nebiuslink", "bin");
    mkdirSync(oldBin, { recursive: true });
    writeFileSync(path.join(oldBin, "nclaude"), "#!/bin/sh\nexec bun old.js claude\n");
    const pathDir = path.join(home, "pathdir");
    mkdirSync(pathDir);
    symlinkSync(path.join(oldBin, "nclaude"), path.join(pathDir, "nclaude"));
    symlinkSync(
      path.join(home, ".nebiusrelay", "bin", "nebiusrelay"),
      path.join(pathDir, "nebiusrelay"),
    );
    symlinkSync("/usr/bin/true", path.join(pathDir, "npi")); // not ours: untouched

    const result = await migrateLegacyInstall({
      home,
      env: { NCONNECT_HOME: newHome },
      argv1: bundle,
      pathDirs: [pathDir],
      stopLegacyService: async () => false,
    });
    expect(result!.repointedLinks.sort()).toEqual(
      [path.join(pathDir, "nclaude"), path.join(pathDir, "nebiusrelay")].sort(),
    );
    expect(readlinkSync(path.join(pathDir, "nclaude"))).toBe(path.join(newHome, "bin", "nclaude"));
    expect(readlinkSync(path.join(pathDir, "nebiusrelay"))).toBe(
      path.join(newHome, "bin", "nconnect"),
    );
    expect(readlinkSync(path.join(pathDir, "npi"))).toBe("/usr/bin/true");
    expect(legacyMigrationNotice(result!)).toContain("Repointed 2 command link(s)");
  });

  test("only exact generated wrappers count as ours", () => {
    const b = "/home/u/.nebiusrelay/bin/nebiusrelay.js";
    expect(isGeneratedWrapper(`#!/usr/bin/env sh\nexec bun "${b}" "$@"\n`, b)).toBe(true);
    expect(
      isGeneratedWrapper(`#!/usr/bin/env sh\nexec bun "${b}" claude "$@"\n`, b, "claude"),
    ).toBe(true);
    // Another bundle that merely shares the file name.
    expect(
      isGeneratedWrapper(`#!/usr/bin/env sh\nexec bun "/opt/custom/nebiusrelay.js" "$@"\n`, b),
    ).toBe(false);
    // Right bundle, wrong harness for this wrapper.
    expect(isGeneratedWrapper(`#!/usr/bin/env sh\nexec bun "${b}" codex "$@"\n`, b, "claude")).toBe(
      false,
    );
    // Extra setup before the exec.
    expect(
      isGeneratedWrapper(
        `#!/usr/bin/env sh\nexport FOO=1\nexec bun "${b}" claude "$@"\n`,
        b,
        "claude",
      ),
    ).toBe(false);
  });

  test("a customized wrapper that still runs the legacy bundle is left alone", async () => {
    const home = makeHome();
    const { legacy, bundle } = legacyInstall(home);
    const custom = `#!/usr/bin/env sh\nexport FOO=1\nexec bun "${bundle}" claude "$@"\n`;
    writeFileSync(path.join(legacy, "bin", "nclaude"), custom);
    const result = await migrateLegacyInstall({
      home,
      env: { NCONNECT_HOME: path.join(home, ".nconnect") },
      argv1: bundle,
      stopLegacyService: async () => false,
    });
    expect(result!.rewroteWrappers).toEqual(["nebiusrelay"]);
    expect(readFileSync(path.join(legacy, "bin", "nclaude"), "utf8")).toBe(custom);
  });

  test("stale links are repaired even when there is no ~/.nebiusrelay at all", async () => {
    const home = makeHome();
    const newBin = path.join(home, ".nconnect", "bin");
    mkdirSync(newBin, { recursive: true });
    writeFileSync(path.join(newBin, "nconnect.js"), "// current bundle\n");
    writeFileSync(path.join(newBin, "nclaude"), "#!/bin/sh\n");
    const oldBin = path.join(home, ".nebiuslink", "bin");
    mkdirSync(oldBin, { recursive: true });
    writeFileSync(path.join(oldBin, "nclaude"), "#!/bin/sh\nexec bun old.js claude\n");
    const pathDir = path.join(home, "pathdir");
    mkdirSync(pathDir);
    symlinkSync(path.join(oldBin, "nclaude"), path.join(pathDir, "nclaude"));

    const result = await migrateLegacyInstall({
      home,
      env: { NCONNECT_HOME: path.join(home, ".nconnect") },
      argv1: path.join(newBin, "nconnect.js"),
      pathDirs: [pathDir],
      stopLegacyService: async () => {
        throw new Error("no legacy home: the service step must not run");
      },
    });
    expect(result!.repointedLinks).toEqual([path.join(pathDir, "nclaude")]);
    expect(readlinkSync(path.join(pathDir, "nclaude"))).toBe(path.join(newBin, "nclaude"));
    expect(existsSync(path.join(home, ".nebiusrelay"))).toBe(false);
  });

  test("leaves the retired ngrok alias for the cleanup: no new wrapper, no rewrite, no repoint", async () => {
    const home = makeHome();
    const { legacy, bundle } = legacyInstall(home);
    const oldNgrok = path.join(legacy, "bin", "ngrok");
    writeFileSync(oldNgrok, `#!/usr/bin/env sh\nexec bun "${bundle}" grok "$@"\n`);
    const pathDir = path.join(home, "pathdir");
    mkdirSync(pathDir);
    symlinkSync(oldNgrok, path.join(pathDir, "ngrok"));
    symlinkSync(path.join(legacy, "bin", "nclaude"), path.join(pathDir, "nclaude"));
    const newHome = path.join(home, ".nconnect");

    const result = await migrateLegacyInstall({
      home,
      env: { NCONNECT_HOME: newHome },
      argv1: bundle,
      pathDirs: [pathDir],
      stopLegacyService: async () => true,
    });

    // Other aliases are still carried over as before.
    expect(result!.rewroteWrappers).toContain("nclaude");
    expect(result!.repointedLinks).toEqual([path.join(pathDir, "nclaude")]);
    // ngrok is not recreated, rewritten or repointed.
    expect(result!.rewroteWrappers).not.toContain("ngrok");
    expect(existsSync(path.join(newHome, "bin", "ngrok"))).toBe(false);
    expect(readFileSync(oldNgrok, "utf8")).toContain(`exec bun "${bundle}" grok`);
    expect(readlinkSync(path.join(pathDir, "ngrok"))).toBe(oldNgrok);
  });

  test("a failed service removal is retried, but at most once a day", async () => {
    const home = makeHome();
    const { bundle } = legacyInstall(home);
    const env = { NCONNECT_HOME: path.join(home, ".nconnect") };
    const day = 24 * 60 * 60 * 1000;
    const t0 = Date.parse("2026-10-06T00:00:00Z");
    let calls = 0;
    const failing = async () => {
      calls += 1;
      return false; // launchctl failed or hung
    };
    const first = await migrateLegacyInstall({
      home,
      env,
      argv1: bundle,
      now: t0,
      stopLegacyService: failing,
    });
    expect(first!.removedService).toBe(false);
    expect(calls).toBe(1);
    // Later the same day: not retried, so startup is never stalled repeatedly.
    await migrateLegacyInstall({
      home,
      env,
      argv1: bundle,
      now: t0 + 60_000,
      stopLegacyService: failing,
    });
    expect(calls).toBe(1);
    // A day later it tries again, and this time succeeds.
    const later = await migrateLegacyInstall({
      home,
      env,
      argv1: bundle,
      now: t0 + day,
      stopLegacyService: async () => true,
    });
    expect(later?.removedService).toBe(true);
  });
});
