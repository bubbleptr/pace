import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";

const scriptUrl = new URL("./package-windows.mjs", import.meta.url).href;

// Exercise the real entry point with synthetic hosts and stubbed child commands;
// never run bun, electron-builder, or alter the staged files.
function runPackage(platform, arch, args = [], fixture = {}) {
  const probe = `
    import childProcess from "node:child_process";
    import fs from "node:fs";
    import module, { syncBuiltinESMExports } from "node:module";
    Object.defineProperty(process, "platform", { value: ${JSON.stringify(platform)} });
    Object.defineProperty(process, "arch", { value: ${JSON.stringify(arch)} });
    process.argv = [process.execPath, ${JSON.stringify(fileURLToPath(new URL("./package-windows.mjs", import.meta.url)))}, ...${JSON.stringify(args)}];
    const fixture = ${JSON.stringify(fixture)};
    const names = ["@earendil-works/pi-ai", "@earendil-works/pi-coding-agent"];
    const declared = fixture.declared ?? Object.fromEntries(names.map(name => [name, "1.10.0"]));
    let installed = fixture.installed ?? Object.fromEntries(names.map(name => [name, "1.10.0"]));
    const bundleNames = ["pi-agent-core", "pi-ai", "pi-codemode", "pi-mcp", "pi-schema", "pi-tui"].map(name => "@earendil-works/" + name);
    const bundleDeps = fixture.bundleDeps ?? Object.fromEntries(bundleNames.map(name => [name, "1.10.0"]));
    const bundled = fixture.bundled ?? Object.fromEntries(bundleNames.map(name => [name, "1.10.0"]));
    const lockDependencies = fixture.lockDependencies ?? bundleDeps;
    const locked = fixture.locked ?? Object.fromEntries(names.map(name => [name, "1.10.0"]));
    const packageEntries = Object.fromEntries(names.map(name => [name, [name + "@" + locked[name], "", name.endsWith("pi-coding-agent") ? { dependencies: lockDependencies } : {}]]));
    const lock = { workspaces: { "packages/backend": { dependencies: fixture.lockDeclared ?? declared } }, packages: packageEntries };
    for (const name of bundleNames) {
      lock.packages[name] = [name + "@" + (fixture.lockBundled?.[name] ?? "1.10.0"), "", {}];
    }
    lock.packages["@earendil-works/pi-tui"] = ["@earendil-works/pi-tui@1.0.0", "", {}];
    lock.packages["@earendil-works/pi-coding-agent/@earendil-works/pi-tui"] = ["@earendil-works/pi-tui@" + (fixture.lockBundled?.["@earendil-works/pi-tui"] ?? "1.10.0"), "", {}];
    const readFileSync = fs.readFileSync;
    const actualLockText = fixture.realLock ? readFileSync(new URL("../bun.lock", ${JSON.stringify(scriptUrl)}), "utf8") : null;
    const actualLock = actualLockText ? JSON.parse(actualLockText.replace(/,\\s*([}\\]])/g, "$1")) : null;
    const agentRoot = "C:/fixture/agent/node_modules";
    const aiRoot = "C:/fixture/ai/node_modules";
    const telemetry = "@earendil-works/pi-telemetry";
    module.createRequire = (from) => ({ resolve: { paths: () => fixture.realLock
      ? [String(from).replaceAll("\\\\", "/").includes("/ai/") ? aiRoot : agentRoot]
      : ["C:/fixture/node_modules"] } });
    const realpathSync = fs.realpathSync;
    fs.realpathSync = (path) => {
      const normalized = String(path).replaceAll("\\\\", "/");
      if (fixture.realLock) {
        if (normalized.includes("/packages/backend/node_modules/@earendil-works/pi-coding-agent")) return agentRoot + "/@earendil-works/pi-coding-agent";
        if (normalized === agentRoot + "/@earendil-works/pi-ai") return "C:/fixture/ai/pkg/@earendil-works/pi-ai";
        if (normalized.includes("/fixture/")) return path;
      }
      return normalized.includes("@earendil-works/pi-coding-agent") ? "C:/fixture/node_modules/@earendil-works/pi-coding-agent" : normalized.includes("C:/fixture/") ? path : realpathSync(path);
    };
    fs.readFileSync = (path, ...options) => {
      const normalized = String(path).replaceAll("\\\\", "/");
      if (normalized.endsWith("/packages/backend/package.json")) {
        console.log("MOCK_READ backend manifest");
        return JSON.stringify({ dependencies: declared });
      }
      if (normalized.endsWith("/bun.lock")) return fixture.realLock ? actualLockText : fixture.trailingLock ? JSON.stringify(lock).replace(/}$/, ",}") : JSON.stringify(lock);
      if (fixture.realLock && normalized.includes("/fixture/") && normalized.endsWith("/package.json")) {
        const name = "@earendil-works/" + normalized.split("/@earendil-works/").pop().split("/")[0];
        const entry = actualLock.packages["@earendil-works/pi-coding-agent/" + name] ?? actualLock.packages[name];
        if (!entry) throw new Error("unknown fixture package " + name);
        const version = name === telemetry ? (normalized.startsWith(agentRoot) ? fixture.agentTelemetry : fixture.telemetryVersion) ?? "1.10.0" : entry[0].slice(name.length + 1);
        console.log("MOCK_READ isolated " + normalized);
        return JSON.stringify({ name, version, dependencies: entry[2]?.dependencies ?? {} });
      }
      if (normalized.endsWith("/fixture/node_modules/@earendil-works/pi-coding-agent/package.json")) {
        return JSON.stringify({ name: names[1], version: installed[names[1]], dependencies: bundleDeps });
      }
      for (const name of bundleNames) {
        if (normalized.endsWith("/fixture/node_modules/" + name + "/package.json")) {
          console.log("MOCK_READ bundle " + name);
          if (bundled[name] == null) {
            const error = new Error("not found");
            error.code = "ENOENOENT";
            throw error;
          }
          return JSON.stringify({ name, version: bundled[name] });
        }
      }
      for (const name of names) {
        if (normalized.endsWith("/packages/backend/node_modules/" + name + "/package.json")) {
          console.log("MOCK_READ " + name);
          if (installed[name] === undefined || installed[name] === null) {
            const error = new Error("not found");
            error.code = "ENOENT";
            throw error;
          }
          const dependencies = fixture.realLock ? actualLock.packages[name][2]?.dependencies : bundleDeps;
          return JSON.stringify({ name, version: installed[name], ...(name.endsWith("pi-coding-agent") ? { dependencies } : {}) });
        }
      }
      return readFileSync(path, ...options);
    };
    childProcess.spawnSync = (command, args) => {
      console.log("MOCK_RUN " + JSON.stringify([command, ...args]));
      if (args[0] === "install" && fixture.installedAfterInstall) installed = fixture.installedAfterInstall;
      return { status: 0 };
    };
    fs.existsSync = (path) => {
      if (!fixture.realLock) return true;
      const normalized = String(path).replaceAll("\\\\", "/");
      if (normalized.startsWith(agentRoot + "/")) return !normalized.endsWith("/" + telemetry) || fixture.agentTelemetry != null;
      if (normalized.startsWith(aiRoot + "/")) return !fixture.telemetryMissing && normalized.endsWith("/" + telemetry);
      return true;
    };
    fs.statSync = () => ({ size: 1024 });
    syncBuiltinESMExports();
    await import(${JSON.stringify(scriptUrl)});
  `;
  return spawnSync(process.execPath, ["--input-type=module", "-e", probe], { encoding: "utf8" });
}

for (const [platform, arch] of [["linux", "x64"], ["darwin", "arm64"], ["win32", "arm64"], ["win32", "ia32"]]) {
  for (const args of [[], ["--force"]]) {
    test(`rejects ${platform}/${arch} before running commands${args.length ? " even with --force" : ""}`, () => {
      const result = runPackage(platform, arch, args);
      assert.equal(result.status, 1);
      assert.match(result.stderr, /win32\/x64/i);
      assert.match(result.stderr, new RegExp(`${platform}/${arch}`));
      assert.doesNotMatch(result.stdout, /MOCK_RUN/);
    });
  }
}

test("win32/x64 retains the build, stage and x64 packaging sequence", () => {
  const result = runPackage("win32", "x64");
  assert.equal(result.status, 0, result.stderr);
  const commands = result.stdout.split(/\r?\n/)
    .filter((line) => line.startsWith("MOCK_RUN "))
    .map((line) => JSON.parse(line.slice("MOCK_RUN ".length)));
  assert.deepEqual(commands.slice(0, 3), [
    ["bun", "install", "--frozen-lockfile"],
    ["bun", "run", "build"],
    ["bun", "run", "stage:node-pty", "--target=win32-x64"],
  ]);
  assert.deepEqual(commands[3], ["bun", "x", "electron-builder", "--config", "electron-builder.yml", "--win", "nsis", "--x64", "--publish", "never", "-c.forceCodeSigning=false"]);
});

test("skip-build is rejected before install or packaging even with --force", () => {
  const result = runPackage("win32", "x64", ["--skip-build", "--force"]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /--skip-build.*(rebuild|build)/i);
  assert.doesNotMatch(result.stdout, /MOCK_RUN/);
});

const piNames = ["@earendil-works/pi-ai", "@earendil-works/pi-coding-agent"];
const matchingPiVersions = Object.fromEntries(piNames.map((name) => [name, "1.10.0"]));

for (const name of piNames) {
  test(`blocks a mismatched ${name} before build or packaging`, () => {
    const result = runPackage("win32", "x64", ["--skip-install"], {
      installed: { ...matchingPiVersions, [name]: "1.3.0" },
    });
    assert.equal(result.status, 1);
    assert.ok(result.stderr.includes(name), result.stderr);
    assert.match(result.stderr, /1\.10\.0/);
    assert.match(result.stderr, /1\.3\.0/);
    assert.doesNotMatch(result.stdout, /MOCK_RUN/);
  });

  test(`blocks a missing ${name} before build or packaging`, () => {
    const result = runPackage("win32", "x64", ["--skip-install"], {
      installed: { ...matchingPiVersions, [name]: null },
    });
    assert.equal(result.status, 1);
    assert.ok(result.stderr.includes(name), result.stderr);
    assert.match(result.stderr, /install|missing|not found/i);
    assert.doesNotMatch(result.stdout, /MOCK_RUN/);
  });

  test(`requires an exact declared version for ${name}`, () => {
    const result = runPackage("win32", "x64", ["--skip-install"], {
      declared: { ...matchingPiVersions, [name]: "^1.10.0" },
    });
    assert.equal(result.status, 1);
    assert.ok(result.stderr.includes(name), result.stderr);
    assert.match(result.stderr, /exact|pinned/i);
    assert.doesNotMatch(result.stdout, /MOCK_RUN/);
  });
}

test("checks installed Pi versions after install and before building", () => {
  const result = runPackage("win32", "x64", [], {
    installed: Object.fromEntries(piNames.map((name) => [name, "1.3.0"])),
    installedAfterInstall: matchingPiVersions,
  });
  assert.equal(result.status, 0, result.stderr);
  const lines = result.stdout.split(/\r?\n/);
  const install = lines.findIndex((line) => line.includes('MOCK_RUN ["bun","install"'));
  const reads = piNames.map((name) => lines.findIndex((line) => line === `MOCK_READ ${name}`));
  const build = lines.findIndex((line) => line.includes('MOCK_RUN ["bun","run","build"'));
  assert.ok(install >= 0 && reads.every((index) => index > install && index < build), result.stdout);
});

test("a failed post-install Pi check stops before build and staging", () => {
  const result = runPackage("win32", "x64", [], {
    installed: { ...matchingPiVersions, [piNames[1]]: "1.3.0" },
  });
  assert.equal(result.status, 1);
  assert.match(result.stdout, /MOCK_RUN \["bun","install"/);
  assert.doesNotMatch(result.stdout, /stage:node-pty|MOCK_RUN \["bun","run","build"/);
});

for (const shortName of ["pi-agent-core", "pi-ai", "pi-codemode", "pi-mcp", "pi-schema", "pi-tui"]) {
  test(`rejects incorrect bundle-resolved ${shortName} before build`, () => {
    const name = `@earendil-works/${shortName}`;
    const bundled = Object.fromEntries(["pi-agent-core", "pi-ai", "pi-codemode", "pi-mcp", "pi-schema", "pi-tui"].map((n) => [`@earendil-works/${n}`, "1.10.0"]));
    const result = runPackage("win32", "x64", ["--skip-install"], { bundled: { ...bundled, [name]: "1.3.0" } });
    assert.equal(result.status, 1);
    assert.ok(result.stderr.includes(name), result.stderr);
    assert.match(result.stderr, /1\.3\.0/);
    assert.doesNotMatch(result.stdout, /MOCK_RUN/);
  });
}

test("real bun.lock accepts telemetry available only from isolated pi-ai importer", () => {
  const result = runPackage("win32", "x64", ["--skip-install"], { realLock: true });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /MOCK_READ isolated .*\/ai\/node_modules\/@earendil-works\/pi-telemetry\/package\.json/);
  assert.match(result.stdout, /MOCK_RUN \["bun","run","build"/);
});

test("real bun.lock rejects wrong telemetry version from isolated pi-ai importer", () => {
  const result = runPackage("win32", "x64", ["--skip-install"], { realLock: true, telemetryVersion: "1.3.0" });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /pi-telemetry.*1\.3\.0/);
  assert.doesNotMatch(result.stdout, /MOCK_RUN/);
});

test("real bun.lock rejects telemetry missing from both importers", () => {
  const result = runPackage("win32", "x64", ["--skip-install"], { realLock: true, telemetryMissing: true });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /pi-telemetry.*not found/);
  assert.doesNotMatch(result.stdout, /MOCK_RUN/);
});

test("real bun.lock uses valid agent telemetry before a wrong importer copy", () => {
  const result = runPackage("win32", "x64", ["--skip-install"], { realLock: true, agentTelemetry: "1.10.0", telemetryVersion: "1.3.0" });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /MOCK_READ isolated .*\/agent\/node_modules\/@earendil-works\/pi-telemetry\/package\.json/);
  assert.doesNotMatch(result.stdout, /MOCK_READ isolated .*\/ai\/node_modules\/@earendil-works\/pi-telemetry/);
});

test("real bun.lock rejects wrong telemetry at agent before falling back to pi-ai", () => {
  const result = runPackage("win32", "x64", ["--skip-install"], { realLock: true, agentTelemetry: "1.3.0" });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /pi-telemetry.*1\.3\.0/);
  assert.doesNotMatch(result.stdout, /MOCK_RUN/);
});

test("accepts Bun trailing commas and the nested pi-tui lock entry", () => {
  const result = runPackage("win32", "x64", ["--skip-install"], { trailingLock: true });
  assert.equal(result.status, 0, result.stderr);
});

test("rejects a mismatched nested pi-tui lock entry", () => {
  const result = runPackage("win32", "x64", ["--skip-install"], {
    lockBundled: { "@earendil-works/pi-tui": "1.9.0" },
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /bun\.lock.*pi-tui/);
  assert.doesNotMatch(result.stdout, /MOCK_RUN/);
});

test("rejects a backend declaration that disagrees with its bun.lock workspace entry", () => {
  const result = runPackage("win32", "x64", ["--skip-install"], {
    lockDeclared: { ...matchingPiVersions, [piNames[0]]: "1.9.0" },
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /bun\.lock/);
  assert.doesNotMatch(result.stdout, /MOCK_RUN/);
});

test("rejects a Pi dependency that disagrees with the coding-agent lock graph", () => {
  const name = "@earendil-works/pi-ai";
  const deps = Object.fromEntries(["pi-agent-core", "pi-ai", "pi-codemode", "pi-mcp", "pi-schema", "pi-tui"].map((n) => [`@earendil-works/${n}`, "1.10.0"]));
  const result = runPackage("win32", "x64", ["--skip-install"], { lockDependencies: { ...deps, [name]: "1.9.0" } });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /bun\.lock/);
  assert.ok(result.stderr.includes(name), result.stderr);
  assert.doesNotMatch(result.stdout, /MOCK_RUN/);
});

test("skip-build rejects even matching installed Pi versions because the existing build is unverified", () => {
  const result = runPackage("win32", "x64", ["--skip-install", "--skip-build"]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /--skip-build.*(rebuild|build)/i);
  assert.doesNotMatch(result.stdout, /MOCK_RUN/);
});

for (const [entry, expectedArgs] of [["package:win", []], ["dist:win", ["--skip-install"]]]) {
  test(`${entry} uses the guarded entry point on every host`, () => {
    const { scripts } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    assert.equal(scripts[entry], ["node", "scripts/package-windows.mjs", ...expectedArgs].join(" "));
    for (const [platform, arch] of [["linux", "x64"], ["darwin", "arm64"], ["win32", "arm64"]]) {
      const result = runPackage(platform, arch, [...expectedArgs, "--force"]);
      assert.equal(result.status, 1, `${entry} must reject ${platform}/${arch}`);
      assert.match(result.stderr, /win32\/x64/);
      assert.doesNotMatch(result.stdout, /MOCK_RUN/);
    }
    const result = runPackage("win32", "x64", expectedArgs);
    assert.equal(result.status, 0, result.stderr);
    const commands = result.stdout.split(/\r?\n/).filter((line) => line.startsWith("MOCK_RUN "));
    assert.equal(commands.length, entry === "dist:win" ? 3 : 4);
    assert.ok(commands.some((line) => line.includes("stage:node-pty")));
    assert.ok(commands.some((line) => line.includes("electron-builder")));
  });
}
