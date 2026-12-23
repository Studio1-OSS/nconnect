import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { removeRetiredWrapperCommands } from "../../cli/src/lib/autoupdate.js";
import { harnessAlias } from "../../cli/src/lib/harness.js";
import { legacyInstallBins } from "../../cli/src/lib/legacy-migration.js";

let root = "";

afterEach(() => {
  if (root) rmSync(root, { recursive: true, force: true });
  root = "";
});

const wrapper = (bundle: string) => `#!/usr/bin/env sh\nexec bun "${bundle}" grok "$@"\n`;

/** A home with the current install, the NebiusRelay one, and a PATH dir. */
function setup() {
  root = mkdtempSync(path.join(tmpdir(), "retired-wrappers-"));
  const binDir = path.join(root, ".nconnect", "bin");
  const bundle = path.join(binDir, "nconnect.js");
  const [relay, link] = legacyInstallBins(root);
  mkdirSync(binDir, { recursive: true });
  mkdirSync(relay!.binDir, { recursive: true });
  const pathDir = path.join(root, "local-bin");
  mkdirSync(pathDir);
  const binDirs = [binDir, relay!.binDir, link!.binDir];
  const bundles = [bundle, relay!.bundle, link!.bundle];
  return { binDir, bundle, relay: relay!, pathDir, binDirs, bundles };
}

describe("retired aliases (ngrok)", () => {
  test("Grok Build has no alias; the others keep theirs", () => {
    expect(harnessAlias("grok")).toBeNull();
    expect(harnessAlias("claude")).toBe("nclaude");
  });

  test("removes our ngrok wrapper and the PATH link to it", async () => {
    const { binDir, bundle, pathDir, binDirs, bundles } = setup();
    const target = path.join(binDir, "ngrok");
    writeFileSync(target, wrapper(bundle), { mode: 0o755 });
    symlinkSync(target, path.join(pathDir, "ngrok"));

    const removed = await removeRetiredWrapperCommands(binDirs, bundles, `${binDir}:${pathDir}`);

    expect(removed).toEqual([target, path.join(pathDir, "ngrok")]);
    expect(existsSync(target)).toBe(false);
    expect(existsSync(path.join(pathDir, "ngrok"))).toBe(false);
  });

  test("removes the NebiusRelay leftover, whether it runs the old or the new bundle", async () => {
    const { bundle, relay, pathDir, binDirs, bundles } = setup();
    const leftover = path.join(relay.binDir, "ngrok");
    // What the migration left on an upgraded Mac: rewritten to run the new bundle.
    writeFileSync(leftover, wrapper(bundle), { mode: 0o755 });
    const relativeLink = path.join(pathDir, "ngrok");
    symlinkSync(path.relative(pathDir, leftover), relativeLink);

    expect(await removeRetiredWrapperCommands(binDirs, bundles, pathDir)).toEqual([
      leftover,
      relativeLink,
    ]);
    expect(existsSync(leftover)).toBe(false);

    // Never migrated: still runs the NebiusRelay bundle.
    writeFileSync(leftover, wrapper(relay.bundle), { mode: 0o755 });
    expect(await removeRetiredWrapperCommands(binDirs, bundles, undefined)).toEqual([leftover]);
  });

  test("leaves a real ngrok, an edited wrapper and unrelated links alone", async () => {
    const { binDir, bundle, relay, pathDir, binDirs, bundles } = setup();
    const edited = path.join(binDir, "ngrok");
    writeFileSync(edited, `#!/usr/bin/env sh\nexport FOO=1\nexec bun "${bundle}" grok "$@"\n`, {
      mode: 0o755,
    });
    // An ngrok in the old dir that runs some other bundle is not ours either.
    const foreign = path.join(relay.binDir, "ngrok");
    writeFileSync(foreign, wrapper("/opt/acme/nconnect.js"), { mode: 0o755 });
    const realDir = path.join(root, "real");
    mkdirSync(realDir);
    writeFileSync(path.join(realDir, "ngrok"), "#!/bin/sh\necho real\n", { mode: 0o755 });
    symlinkSync(path.join(realDir, "ngrok"), path.join(pathDir, "ngrok"));

    const removed = await removeRetiredWrapperCommands(
      binDirs,
      bundles,
      `${binDir}:${pathDir}:${realDir}`,
    );

    expect(removed).toEqual([]);
    expect(existsSync(edited)).toBe(true);
    expect(existsSync(foreign)).toBe(true);
    expect(existsSync(path.join(realDir, "ngrok"))).toBe(true);
    expect(existsSync(path.join(pathDir, "ngrok"))).toBe(true);
  });

  test("does nothing when there is no old wrapper", async () => {
    const { pathDir, binDirs, bundles } = setup();
    expect(await removeRetiredWrapperCommands(binDirs, bundles, pathDir)).toEqual([]);
    expect(await removeRetiredWrapperCommands(binDirs, bundles, undefined)).toEqual([]);
  });
});
