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
 *   --skip-build    reuse apps/desktop/out (skips typecheck + electron-vite build)
 *   --force         run on a non-Windows host (needs Wine for NSIS)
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
import { existsSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const args = new Set(process.argv.slice(2));
const skipInstall = args.has("--skip-install");
const skipBuild = args.has("--skip-build");
const force = args.has("--force");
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

function formatSize(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function main() {
  if (process.platform !== "win32" && !force) {
    fail(
      `Windows installers must be built on Windows (received ${process.platform}). Pass --force to try anyway with Wine.`,
    );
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
  if (!skipBuild) {
    run("Typecheck and build", "bun", ["run", "build"]);
  }
  run("Stage node-pty", "bun", ["run", "stage:node-pty"]);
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
