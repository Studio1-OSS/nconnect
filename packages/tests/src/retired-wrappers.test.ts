import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { removeRetiredWrapperCommands } from "../../cli/src/lib/autoupdate.js";

let root = "";

afterEach(() => {
  if (root) rmSync(root, { recursive: true, force: true });
  root = "";
});

function setup() {
  root = mkdtempSync(path.join(tmpdir(), "retired-wrappers-"));
  const binDir = path.join(root, ".nconnect", "bin");
  const pathDir = path.join(root, "local-bin");
  mkdirSync(binDir, { recursive: true });
  mkdirSync(pathDir);
  const bundle = path.join(binDir, "nconnect.js");
  return { binDir, pathDir, bundle };
}

describe("retired wrapper commands (the old ngrok alias)", () => {
  test("removes our ngrok wrapper and the PATH link to it", async () => {
    const { binDir, pathDir, bundle } = setup();
    const wrapper = path.join(binDir, "ngrok");
    writeFileSync(wrapper, `#!/usr/bin/env sh\nexec bun "${bundle}" grok "$@"\n`, { mode: 0o755 });
    symlinkSync(wrapper, path.join(pathDir, "ngrok"));

    const removed = await removeRetiredWrapperCommands(binDir, bundle, `${binDir}:${pathDir}`);

    expect(removed).toEqual(["ngrok"]);
    expect(existsSync(wrapper)).toBe(false);
    expect(existsSync(path.join(pathDir, "ngrok"))).toBe(false);
  });

  test("leaves a real ngrok, an edited wrapper and unrelated links alone", async () => {
    const { binDir, pathDir, bundle } = setup();
    // A user-edited wrapper in our bin dir is theirs now.
    const edited = path.join(binDir, "ngrok");
    writeFileSync(edited, `#!/usr/bin/env sh\nexport FOO=1\nexec bun "${bundle}" grok "$@"\n`, {
      mode: 0o755,
    });
    // The real ngrok, and a link named ngrok that points somewhere else.
    const realDir = path.join(root, "real");
    mkdirSync(realDir);
    writeFileSync(path.join(realDir, "ngrok"), "#!/bin/sh\necho real\n", { mode: 0o755 });
    symlinkSync(path.join(realDir, "ngrok"), path.join(pathDir, "ngrok"));

    const removed = await removeRetiredWrapperCommands(
      binDir,
      bundle,
      `${binDir}:${pathDir}:${realDir}`,
    );

    expect(removed).toEqual([]);
    expect(existsSync(edited)).toBe(true);
    expect(existsSync(path.join(realDir, "ngrok"))).toBe(true);
    expect(existsSync(path.join(pathDir, "ngrok"))).toBe(true);
  });

  test("does nothing when there is no old wrapper", async () => {
    const { binDir, pathDir, bundle } = setup();
    expect(await removeRetiredWrapperCommands(binDir, bundle, pathDir)).toEqual([]);
    expect(await removeRetiredWrapperCommands(binDir, bundle, undefined)).toEqual([]);
  });
});
