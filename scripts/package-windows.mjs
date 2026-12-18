#!/usr/bin/env node
/**
 * Build the Windows x64 installer for Pace.
 *
 * The installer is an NSIS setup that lets the user pick the install
 * directory (`oneClick: false` + `allowToChangeInstallationDirectory: true`
 * in electron-builder.yml). This script guards that contract, runs the same
 * steps as `bun run dist:win`, and reports the produced artifact.
 *
 * Usage:
 *   node scripts/package-windows.mjs [--skip-install] [--skip-build] [--force]
 *                                    [--binaries-mirror=<url>] [--electron-mirror=<url>]
 *
 *   --skip-install  reuse the current node_modules instead of `bun install`
 *   --skip-build    rejected: existing build provenance cannot be verified
 *   --force         legacy option; cannot bypass the win32/x64 host requirement
 *   --binaries-mirror=<url>
 *                   download electron-builder's helper binaries (NSIS, 7zip,
 *                   icons) from a mirror when GitHub releases are unreachable,
 *                   e.g. https://npmmirror.com/mirrors/electron-builder-binaries/
 *   --electron-mirror=<url>
 *                   download the Electron runtime zip from a mirror, e.g.
 *                   https://npmmirror.com/mirrors/electron/
 *
 * Both mirror flags also read ELECTRON_BUILDER_BINARIES_MIRROR / ELECTRON_MIRROR.
 */

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const args = new Set(process.argv.slice(2));
const skipInstall = args.has("--skip-install");
const skipBuild = args.has("--skip-build");
const mirrorArg = process.argv
  .slice(2)
  .find((arg) => arg.startsWith("--binaries-mirror="));
const electronMirrorArg = process.argv
  .slice(2)
  .find((arg) => arg.startsWith("--electron-mirror="));
const binariesMirror =
  mirrorArg?.slice("--binaries-mirror=".length) ||
  process.env.ELECTRON_BUILDER_BINARIES_MIRROR ||
  undefined;
const electronMirror =
  electronMirrorArg?.slice("--electron-mirror=".length) ||
  process.env.ELECTRON_MIRROR ||
  undefined;

function fail(message) {
  console.error(`✗ ${message}`);
  process.exit(1);
}

function readJson(relativePath) {
  return JSON.parse(readFileSync(resolve(repoRoot, relativePath), "utf8"));
}

/**
 * Pull one top-level block out of electron-builder.yml.
 *
 * The repo has no YAML dependency available to plain Node, and the file is a
 * flat two-level config, so a section scanner is enough for the few keys this
 * script asserts on.
 */
function readYamlSection(text, section) {
  const collected = [];
  let inside = false;

  for (const line of text.split(/\r?\n/)) {
    if (/^[A-Za-z][\w-]*:/.test(line)) {
      inside = line.startsWith(`${section}:`);
      if (inside) collected.push(line.slice(section.length + 1));
      continue;
    }
    if (inside) collected.push(line);
  }

  return collected.join("\n");
}

function run(label, command, commandArgs, env = process.env) {
  console.log(`\n▸ ${label}\n  ${command} ${commandArgs.join(" ")}`);
  const result = spawnSync(command, commandArgs, {
    cwd: repoRoot,
    stdio: "inherit",
    env,
    // bun/electron-builder are .cmd shims on Windows.
    shell: process.platform === "win32",
  });

  if (result.error) {
    fail(`${label} could not start: ${result.error.message}`);
  }
  if (result.status !== 0) {
    fail(`${label} failed with exit code ${result.status ?? "unknown"}.`);
  }
}

/**
 * The installer must stay a non-one-click NSIS setup: a one-click installer
 * silently drops the user into %LOCALAPPDATA%\Programs and cannot be pointed
 * at another drive, which is exactly what this script promises not to ship.
 */
function assertInstallerAllowsDirectoryChoice(builderYaml) {
  const problems = [];
  const nsis = readYamlSection(builderYaml, "nsis");
  const win = readYamlSection(builderYaml, "win");

  if (!/^\s*oneClick:\s*false\s*$/m.test(nsis)) {
    problems.push("nsis.oneClick must be false so the setup wizard is shown.");
  }
  if (!/^\s*allowToChangeInstallationDirectory:\s*true\s*$/m.test(nsis)) {
    problems.push("nsis.allowToChangeInstallationDirectory must be true.");
  }
  if (!/target:\s*nsis/.test(win) || !/-\s*x64/.test(win)) {
    problems.push("win.target must include the nsis target for x64.");
  }
  if (!/^\s*forceCodeSigning:\s*false\s*$/m.test(win)) {
    problems.push("win.forceCodeSigning must stay false for unsigned local builds.");
  }

  if (problems.length > 0) {
    fail(
      `electron-builder.yml does not allow choosing the install directory:\n  - ${problems.join("\n  - ")}`,
    );
  }
}

// Bun's text lockfile is JSON with trailing commas. Remove only commas outside
// strings; reject unsupported syntax rather than guessing at the lock graph.
function readBunLock() {
  const text = readFileSync(resolve(repoRoot, "bun.lock"), "utf8");
  let output = "";
  let inString = false;
  let escaped = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inString) {
      output += char;
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
    } else if (char === '"') {
      inString = true;
      output += char;
    } else if (char !== "," || !/^\s*[}\]]/.test(text.slice(i + 1))) {
      output += char;
    }
  }
  return JSON.parse(output);
}

function assertInstalledPiVersions() {
  const manifestPath = "packages/backend/package.json";
  let manifest;
  try {
    manifest = readJson(manifestPath);
  } catch (error) {
    fail(`Cannot read ${manifestPath}: ${error.message}`);
  }

  const directNames = ["@earendil-works/pi-ai", "@earendil-works/pi-coding-agent"];
  const installedPackages = {};
  for (const name of directNames) {
    const declared = manifest?.dependencies?.[name];
    if (typeof declared !== "string" || !/^\d+\.\d+\.\d+$/.test(declared)) {
      fail(`${name} must have an exact pinned version in ${manifestPath} (received ${String(declared)}).`);
    }

    const installedPath = `packages/backend/node_modules/${name}/package.json`;
    let installed;
    try {
      installed = readJson(installedPath);
    } catch (error) {
      fail(`Cannot read installed ${name} at ${installedPath}: ${error.message}. Restore dependencies before packaging.`);
    }
    if (installed?.name !== name || installed?.version !== declared) {
      fail(`${name} version mismatch: ${manifestPath} declares ${declared}, installed version is ${String(installed?.version)} (name: ${String(installed?.name)}). Restore dependencies before packaging.`);
    }
    installedPackages[name] = installed;
  }

  let lock;
  try {
    lock = readBunLock();
  } catch (error) {
    fail(`Cannot read bun.lock: ${error.message}`);
  }
  const agentName = "@earendil-works/pi-coding-agent";
  const lockedPackage = (name, parent) =>
    lock?.packages?.[`${parent}/${name}`] ?? lock?.packages?.[name];
  for (const name of directNames) {
    const declared = manifest.dependencies[name];
    if (lock?.workspaces?.["packages/backend"]?.dependencies?.[name] !== declared ||
        lockedPackage(name, "@pace/backend")?.[0] !== `${name}@${declared}`) {
      fail(`bun.lock does not match the backend declaration for ${name} (${declared}).`);
    }
  }

  // electron.vite.config.ts dereferences this package and resolves Pi imports
  // from it, not necessarily from packages/backend/node_modules.
  let agentDirectory;
  try {
    agentDirectory = realpathSync(resolve(repoRoot, "packages/backend/node_modules", agentName));
  } catch (error) {
    fail(`Cannot resolve ${agentName} for the bundle: ${error.message}`);
  }
  const requireFromAgent = createRequire(join(agentDirectory, "package.json"));
  const pending = [[agentName, installedPackages[agentName], lockedPackage(agentName, "@pace/backend"), agentDirectory, [agentName]]];
  const checked = new Set();
  while (pending.length > 0) {
    const [parentName, parent, lockedParent, parentDirectory, ancestry] = pending.pop();
    const key = JSON.stringify([parentDirectory, ancestry]);
    if (checked.has(key)) continue;
    checked.add(key);
    const lockedDeps = lockedParent?.[2]?.dependencies ?? {};
    const actualDeps = parent?.dependencies ?? {};
    const piNames = new Set([...Object.keys(lockedDeps), ...Object.keys(actualDeps)].filter((name) => name.startsWith("@earendil-works/")));
    for (const name of piNames) {
      const expected = lockedDeps[name];
      // Bun lock keys can be nested under the actual dependency chain.
      let entry;
      for (let i = 0; i < ancestry.length && !entry; i++) {
        entry = lock?.packages?.[[...ancestry.slice(i), name].join("/")];
      }
      entry ??= lock?.packages?.[name];
      if (typeof expected !== "string" || !/^\d+\.\d+\.\d+$/.test(expected) ||
          actualDeps[name] !== expected || entry?.[0] !== `${name}@${expected}`) {
        fail(`bun.lock Pi dependency mismatch for ${name} required by ${parentName} (installed declaration: ${String(actualDeps[name])}, locked: ${String(expected)}).`);
      }
      let directory;
      try {
        // Approximate Vite's importer precedence at package-directory level:
        // agent first, then the actual importing package. This manifest check
        // does not prove Vite's export/subpath resolution or final module graph.
        const requireFromParent = createRequire(join(parentDirectory, "package.json"));
        const roots = [requireFromAgent, requireFromParent];
        for (const resolver of roots) {
          directory = resolver.resolve.paths(name)?.map((root) => join(root, name)).find((path) => existsSync(path));
          if (directory) break;
        }
        if (!directory) throw new Error(`package not found from ${agentDirectory} or importer ${parentDirectory}`);
        directory = realpathSync(directory);
        const resolved = JSON.parse(readFileSync(join(directory, "package.json"), "utf8"));
        if (resolved.name !== name || resolved.version !== expected) {
          throw new Error(`found ${String(resolved.name)}@${String(resolved.version)}, expected ${name}@${expected}`);
        }
        if (ancestry.includes(name)) throw new Error(`cyclic Pi dependency chain: ${[...ancestry, name].join(" -> ")}`);
        pending.push([name, resolved, entry, directory, [...ancestry, name]]);
        if (name === "@earendil-works/pi-codemode") {
          const sibling = realpathSync(join(dirname(agentDirectory), "pi-codemode"));
          const siblingPackage = JSON.parse(readFileSync(join(sibling, "package.json"), "utf8"));
          if (siblingPackage.name !== name || siblingPackage.version !== expected) {
            throw new Error(`codemode asset source has ${String(siblingPackage.name)}@${String(siblingPackage.version)}, expected ${name}@${expected}`);
          }
        }
      } catch (error) {
        fail(`Cannot validate Pi importer candidate ${name}: ${error.message}`);
      }
    }
  }
  console.log("  Backend and Pi importer candidate manifest versions match the checked bun.lock entries (not file integrity).");
}

function formatSize(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function main() {
  // stage:node-pty selects the native package for the host, not the target.
  // Never allow --force to produce an installer with the wrong native module.
  if (process.platform !== "win32" || process.arch !== "x64") {
    fail(
      `Windows x64 installers require a win32/x64 host so node-pty matches the target (received ${process.platform}/${process.arch}); --force cannot override this requirement.`,
    );
  }

  if (skipBuild) {
    fail("--skip-build cannot verify the existing build's provenance; remove the flag and rebuild before packaging.");
  }

  const builderYaml = readFileSync(resolve(repoRoot, "electron-builder.yml"), "utf8");
  assertInstallerAllowsDirectoryChoice(builderYaml);

  const { version } = readJson("package.json");
  console.log(`Pace ${version} — Windows x64 NSIS installer`);
  if (binariesMirror) {
    console.log(`  helper binaries mirror: ${binariesMirror}`);
  }
  if (electronMirror) {
    console.log(`  electron mirror: ${electronMirror}`);
  }

  if (!skipInstall) {
    run("Install dependencies", "bun", ["install", "--frozen-lockfile"]);
  }
  assertInstalledPiVersions();
  run("Typecheck and build", "bun", ["run", "build"]);
  run("Stage node-pty", "bun", ["run", "stage:node-pty", "--target=win32-x64"]);
  run(
    "Package NSIS installer",
    "bun",
    [
      "x",
      "electron-builder",
      "--config",
      "electron-builder.yml",
      "--win",
      "nsis",
      "--x64",
      "--publish",
      "never",
      "-c.forceCodeSigning=false",
    ],
    {
      ...process.env,
      ...(binariesMirror
        ? { ELECTRON_BUILDER_BINARIES_MIRROR: binariesMirror }
        : {}),
      ...(electronMirror ? { ELECTRON_MIRROR: electronMirror } : {}),
    },
  );

  const artifact = join(repoRoot, "dist", `Pace-${version}-win-x64.exe`);
  if (!existsSync(artifact)) {
    fail(`Expected installer was not produced: ${artifact}`);
  }

  console.log(
    `\n✓ ${artifact}\n  ${formatSize(statSync(artifact).size)} — unsigned, installs to a directory you choose.`,
  );
}

main();
