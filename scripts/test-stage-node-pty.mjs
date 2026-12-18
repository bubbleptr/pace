import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const scriptUrl = new URL("./stage-node-pty.mjs", import.meta.url).href;

test("bun forwards the target argument to the staging script", () => {
  const root = mkdtempSync(join(tmpdir(), "pace-stage-args-"));
  try {
    writeFileSync(join(root, "package.json"), JSON.stringify({ scripts: { "stage:node-pty": "node probe.mjs" } }));
    writeFileSync(join(root, "probe.mjs"), 'console.log("PROBE_ARGS " + JSON.stringify(process.argv.slice(2)));');
    const windows = process.platform === "win32";
    const result = spawnSync(
      windows ? "bun run stage:node-pty --target=win32-x64" : "bun",
      windows ? [] : ["run", "stage:node-pty", "--target=win32-x64"],
      { cwd: root, encoding: "utf8", shell: windows },
    );
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /PROBE_ARGS \["--target=win32-x64"\]/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// Simulate package resolution and file operations; never touch staged modules.
function runStage(platform, arch, args = []) {
  const probe = `
    import fs from "node:fs";
    import module from "node:module";
    Object.defineProperty(process, "platform", { value: ${JSON.stringify(platform)} });
    Object.defineProperty(process, "arch", { value: ${JSON.stringify(arch)} });
    process.argv = [process.execPath, ${JSON.stringify(fileURLToPath(new URL("./stage-node-pty.mjs", import.meta.url)))}, ...${JSON.stringify(args)}];
    module.createRequire = () => ({ resolve: (name) => "C:/fixture/" + name + "/index.js" });
    fs.readdirSync = () => [];
    fs.rmSync = (path) => console.log("MOCK_RM " + path);
    fs.cpSync = (source, target) => console.log("MOCK_COPY " + source + " -> " + target);
    module.syncBuiltinESMExports();
    await import(${JSON.stringify(scriptUrl)});
  `;
  return spawnSync(process.execPath, ["--input-type=module", "-e", probe], { encoding: "utf8" });
}

for (const [platform, arch] of [["linux", "x64"], ["darwin", "arm64"], ["win32", "arm64"]]) {
  test(`Windows-target staging rejects ${platform}/${arch} before touching staged modules`, () => {
    const result = runStage(platform, arch, ["--target=win32-x64"]);
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, /win32\/x64/);
    assert.doesNotMatch(result.stdout, /MOCK_(RM|COPY)/);
  });
}

for (const [platform, arch, args] of [
  ["win32", "x64", ["--target=win32-x64"]],
  ["darwin", "arm64", []],
  ["linux", "x64", []],
]) {
  test(`staging selects the ${platform}/${arch} native package`, () => {
    const result = runStage(platform, arch, args);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, new RegExp(`MOCK_COPY .*node-pty-${platform}-${arch}`));
  });
}
