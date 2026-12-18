import { chmod, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { VERSION as PI_VERSION } from "@earendil-works/pi-coding-agent";
import { describe, expect, it, vi } from "vitest";
import { createEnvironmentPreflightReader } from "./environment-preflight";

async function tempRoots() {
  const root = await mkdtemp(join(tmpdir(), "pigui-preflight-"));
  const agentDir = join(root, "agent");
  const dataDir = join(root, "data");
  await mkdir(agentDir, { recursive: true });
  await mkdir(dataDir, { recursive: true });
  return { root, agentDir, dataDir };
}

describe("default Git lookup", () => {
  it.skipIf(process.platform !== "win32")("finds Git from a Windows Path containing spaces", async () => {
    const root = await mkdtemp(join(tmpdir(), "preflight git "));
    try {
      const git = join(root, "git.EXE");
      await writeFile(git, "fixture");
      const env = { Path: root };
      const runVersion = vi.fn(async () => "git version fixture");
      const reader = createEnvironmentPreflightReader({
        agentDir: join(root, "agent"),
        dataDir: join(root, "data"),
        env,
        runVersion,
      });

      const report = await reader.run();
      expect(report.checks.find((check) => check.id === "git")).toMatchObject({
        status: "pass",
        detail: "git version fixture",
      });
      expect(runVersion).toHaveBeenCalledWith(git, ["--version"], env);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it.skipIf(process.platform !== "win32")("prefers PATH over Path on Windows, even when PATH is empty", async () => {
    const root = await mkdtemp(join(tmpdir(), "preflight git "));
    try {
      const preferred = join(root, "preferred path");
      const fallback = join(root, "fallback path");
      await mkdir(preferred);
      await mkdir(fallback);
      await writeFile(join(preferred, "git.EXE"), "fixture");
      await writeFile(join(fallback, "git.EXE"), "fixture");
      const runVersion = vi.fn(async () => "git version fixture");
      const env = { PATH: preferred, Path: fallback };
      const reader = createEnvironmentPreflightReader({
        agentDir: join(root, "agent"), dataDir: join(root, "data"), env, runVersion,
      });
      expect((await reader.run()).checks.find((check) => check.id === "git")?.status).toBe("pass");
      expect(runVersion).toHaveBeenCalledWith(join(preferred, "git.EXE"), ["--version"], env);

      runVersion.mockClear();
      const emptyPathReader = createEnvironmentPreflightReader({
        agentDir: join(root, "agent"), dataDir: join(root, "data"),
        env: { PATH: "", Path: fallback }, runVersion,
      });
      expect((await emptyPathReader.run()).checks.find((check) => check.id === "git")?.status).toBe("skip");
      expect(runVersion).not.toHaveBeenCalled();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it.skipIf(process.platform === "win32")("does not use Path as a fallback on POSIX", async () => {
    const root = await mkdtemp(join(tmpdir(), "preflight git "));
    try {
      const git = join(root, "git");
      await writeFile(git, "fixture");
      await chmod(git, 0o755);
      const runVersion = vi.fn(async () => "git version fixture");
      const reader = createEnvironmentPreflightReader({
        agentDir: join(root, "agent"), dataDir: join(root, "data"),
        env: { Path: root }, runVersion,
      });
      expect((await reader.run()).checks.find((check) => check.id === "git")?.status).toBe("skip");
      expect(runVersion).not.toHaveBeenCalled();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

describe("environment preflight", () => {
  it("uses the bundled SDK without requiring or reporting a global pi CLI", async () => {
    const { agentDir, dataDir } = await tempRoots();
    await writeFile(
      join(agentDir, "auth.json"),
      JSON.stringify({ openai: { type: "api_key", key: "test-key" } }),
      "utf8",
    );

    const whichCommand = vi.fn(async (command: string) =>
      command === "git" ? "/bin/git" : null,
    );
    const reader = createEnvironmentPreflightReader({
      agentDir,
      dataDir,
      whichCommand,
      runVersion: async () => "git version 2.45.0",
    });

    const report = await reader.run();
    expect(report.requiredPassed).toBe(true);
    expect(report.canContinue).toBe(true);
    expect(report.checks.map((check) => check.id)).toEqual([
      "pi_runtime",
      "data_directory",
      "model_auth",
      "git",
    ]);
    expect(report.checks.find((check) => check.id === "git")?.status).toBe("pass");
    expect(whichCommand).not.toHaveBeenCalledWith("pi", expect.anything());
    expect(report.checks.find((check) => check.id === "pi_runtime")).toMatchObject({
      status: "pass",
      // The preflight must report the engine actually installed, not a pinned literal.
      detail: expect.stringContaining(`Pi ${PI_VERSION} · SDK`),
    });
  });

  it("reports a broken bundled engine even when a global CLI exists", async () => {
    const { agentDir, dataDir } = await tempRoots();
    const reader = createEnvironmentPreflightReader({
      agentDir,
      dataDir,
      whichCommand: async (command) => command === "pi" ? "/bin/pi" : null,
      inspectRuntime: async () => {
        throw new Error("Bundled SDK module could not load");
      },
    });

    const report = await reader.run();
    expect(report.requiredPassed).toBe(false);
    expect(report.canContinue).toBe(false);
    expect(report.checks.find((check) => check.id === "pi_runtime")?.status).toBe("fail");
    expect(report.checks.find((check) => check.id === "pi_runtime")?.detail).toContain("Bundled SDK module could not load");
    expect(JSON.stringify(report.checks[0].remediation)).not.toContain("Install Pi");
    expect(report.checks.find((check) => check.id === "model_auth")?.status).toBe("fail");
    expect(report.checks.find((check) => check.id === "git")?.status).toBe("skip");
  });

  it("treats forced E2E git-missing as optional skip without blocking continue", async () => {
    const { agentDir, dataDir } = await tempRoots();
    await writeFile(
      join(agentDir, "auth.json"),
      JSON.stringify({ openai: { type: "api_key", key: "test-key" } }),
      "utf8",
    );

    const reader = createEnvironmentPreflightReader({
      agentDir,
      dataDir,
      env: {
        ...process.env,
        PACE_E2E: "1",
        PACE_E2E_FORCE_GIT_MISSING: "1",
      },
      whichCommand: async (command) => (command === "pi" ? "/bin/pi" : "/usr/bin/git"),
      runVersion: async () => "ok",
    });

    const report = await reader.run();
    expect(report.canContinue).toBe(true);
    expect(report.checks.find((check) => check.id === "git")).toMatchObject({
      severity: "optional",
      status: "skip",
    });
  });

  it("refuses complete while required checks fail and persists on success", async () => {
    const { agentDir, dataDir } = await tempRoots();
    await writeFile(
      join(agentDir, "auth.json"),
      JSON.stringify({ openai: { type: "api_key", key: "test-key" } }),
      "utf8",
    );

    const failing = createEnvironmentPreflightReader({
      agentDir,
      dataDir,
      inspectRuntime: async () => { throw new Error("Bundled engine unavailable"); },
      whichCommand: async (command) => (command === "git" ? "/usr/bin/git" : null),
      runVersion: async () => "git version 2.45.0",
      now: () => new Date("2026-07-25T12:00:00.000Z"),
    });
    await expect(failing.complete()).rejects.toThrow(/required checks/i);

    const ready = createEnvironmentPreflightReader({
      agentDir,
      dataDir,
      whichCommand: async (command) =>
        command === "pi" || command === "git" ? `/usr/bin/${command}` : null,
      runVersion: async () => "ok",
      now: () => new Date("2026-07-25T12:00:00.000Z"),
    });
    const status = await ready.complete();
    expect(status.completedAt).toBe("2026-07-25T12:00:00.000Z");
    await expect(ready.getStatus()).resolves.toEqual(
      expect.objectContaining({ completedAt: "2026-07-25T12:00:00.000Z" }),
    );
  });
});
