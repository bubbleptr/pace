import { mkdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { mkdtempSync, promises as nodeFs } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { describe, expect, it, vi } from "vitest";
import { createNodeExecutionCheckoutGitClient } from "./execution-checkout";

function git(cwd: string, args: string[]) {
  execFileSync("git", args, { cwd, stdio: "pipe" });
}

function revParse(cwd: string, ref: string) {
  return execFileSync("git", ["-C", cwd, "rev-parse", ref], { encoding: "utf8" }).trim();
}

async function commitOnNewBranch(repoRoot: string, branch: string) {
  git(repoRoot, ["checkout", "-b", branch]);
  await writeFile(join(repoRoot, `${branch}.txt`), `${branch}\n`);
  git(repoRoot, ["add", "."]);
  git(repoRoot, ["commit", "-m", branch]);
  git(repoRoot, ["checkout", "main"]);
}

async function createRepo() {
  const tempDir = mkdtempSync(join(tmpdir(), "pig-git-"));
  const repoRoot = join(tempDir, "repo");

  await mkdir(repoRoot);
  await writeFile(join(repoRoot, "README.md"), "fixture\n");
  git(tempDir, ["init", "--initial-branch=main", "repo"]);
  git(repoRoot, ["config", "user.name", "Pig Test"]);
  git(repoRoot, ["config", "user.email", "pig@example.com"]);
  git(repoRoot, ["add", "."]);
  git(repoRoot, ["commit", "-m", "init"]);

  return { tempDir, repoRoot };
}

describe("backend execution checkout git client", () => {
  it.skipIf(process.platform === "win32")("preserves a trailing newline in the Git repository directory name", async () => {
    const tempDir = mkdtempSync(join(tmpdir(), "pig-git-newline-"));
    try {
      const repoRoot = join(tempDir, "repo\n");
      const projectRoot = join(repoRoot, "web");
      await mkdir(projectRoot, { recursive: true });
      git(repoRoot, ["init"]);
      await expect(createNodeExecutionCheckoutGitClient().resolveGitProject?.({ projectRoot })).resolves.toEqual({
        repoRoot: await realpath(repoRoot), projectRoot: await realpath(projectRoot), projectRelativePath: "web",
      });
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  }, 15000);

  it("distinguishes an inaccessible project from an existing non-Git directory", async () => {
    const tempDir = mkdtempSync(join(tmpdir(), "pig-git-resolution-"));
    try {
      const client = createNodeExecutionCheckoutGitClient();
      await expect(client.resolveGitProject?.({ projectRoot: tempDir })).resolves.toBeNull();
      await expect(client.resolveGitProject?.({ projectRoot: join(tempDir, "missing") })).rejects.toThrow();
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });

  it("detects Git repositories and creates detached worktrees", async () => {
    const { tempDir, repoRoot } = await createRepo();
    const checkoutRoot = join(tempDir, "pig-worktrees", "session-1");
    const client = createNodeExecutionCheckoutGitClient();

    await expect(client.isGitRepository(repoRoot)).resolves.toBe(true);
    await expect(client.isGitRepository(join(tempDir, "not-a-repo"))).resolves.toBe(false);
    await expect(
      client.addDetachedWorktree({
        repoRoot,
        checkoutRoot,
        sessionId: "session-1",
      }),
    ).resolves.toBeUndefined();

    const worktrees = execFileSync("git", ["-C", repoRoot, "worktree", "list", "--porcelain"], {
      encoding: "utf8",
    });

    expect(worktrees).toContain(checkoutRoot.replace(/\\/g, "/"));
    expect(execFileSync("git", ["-C", checkoutRoot, "status", "--short"], {
      encoding: "utf8",
    })).toBe("");
  });

  it("cuts the worktree from HEAD when no base ref is chosen", async () => {
    const { tempDir, repoRoot } = await createRepo();
    await commitOnNewBranch(repoRoot, "feature");
    const checkoutRoot = join(tempDir, "pig-worktrees", "session-1");

    await createNodeExecutionCheckoutGitClient().addDetachedWorktree({
      repoRoot,
      checkoutRoot,
      sessionId: "session-1",
    });

    expect(revParse(checkoutRoot, "HEAD")).toBe(revParse(repoRoot, "main"));
  });

  it("cuts the worktree from the chosen base branch without moving the project", async () => {
    const { tempDir, repoRoot } = await createRepo();
    await commitOnNewBranch(repoRoot, "feature");
    const checkoutRoot = join(tempDir, "pig-worktrees", "session-1");

    await createNodeExecutionCheckoutGitClient().addDetachedWorktree({
      repoRoot,
      checkoutRoot,
      sessionId: "session-1",
      baseRef: "feature",
    });

    expect(revParse(checkoutRoot, "HEAD")).toBe(revParse(repoRoot, "feature"));
    expect(revParse(checkoutRoot, "HEAD")).not.toBe(revParse(repoRoot, "main"));
    expect(
      execFileSync("git", ["-C", repoRoot, "branch", "--show-current"], {
        encoding: "utf8",
      }).trim(),
    ).toBe("main");
  });

  it("refuses an existing empty checkout directory without modifying it", async () => {
    const { tempDir, repoRoot } = await createRepo();
    try {
      const checkoutRoot = join(tempDir, "existing-empty");
      await mkdir(checkoutRoot);
      await expect(createNodeExecutionCheckoutGitClient().addDetachedWorktree({
        repoRoot, checkoutRoot, sessionId: "session-1",
      })).rejects.toThrow(/exist/i);
      expect(await nodeFs.readdir(checkoutRoot)).toEqual([]);
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  }, 30000);

  it("retains existing data when a checkout path is already occupied", async () => {
    const { tempDir, repoRoot } = await createRepo();
    try {
      const checkoutRoot = join(tempDir, "occupied");
      await mkdir(checkoutRoot);
      const sentinel = join(checkoutRoot, "user-data.txt");
      await writeFile(sentinel, "keep this\n");

      await expect(createNodeExecutionCheckoutGitClient().addDetachedWorktree({
        repoRoot, checkoutRoot, sessionId: "session-1",
      })).rejects.toThrow("git worktree add failed");
      expect(await readFile(sentinel, "utf8")).toBe("keep this\n");
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });

  it.each(["branch", "HEAD"] as const)(
    "uses the validated commit when %s moves before worktree creation",
    async (refKind) => {
      const { tempDir, repoRoot } = await createRepo();
      let restoreMkdir: (() => void) | undefined;
      try {
        const projectRoot = join(repoRoot, "project");
        await mkdir(projectRoot);
        await writeFile(join(projectRoot, "version.txt"), "validated\n");
        git(repoRoot, ["add", "."]);
        git(repoRoot, ["commit", "-m", "validated project"]);
        const validatedCommit = revParse(repoRoot, "HEAD");
        git(repoRoot, ["branch", "selected", validatedCommit]);
        await writeFile(join(projectRoot, "version.txt"), "moved\n");
        git(repoRoot, ["add", "."]);
        git(repoRoot, ["commit", "-m", "changed project"]);
        const movedCommit = revParse(repoRoot, "HEAD");
        if (refKind === "HEAD") git(repoRoot, ["checkout", "--detach", validatedCommit]);

        const checkoutRoot = join(tempDir, "pig-worktrees", "session-1");
        let switched = false;
        // This mkdir is the first operation after tree validation. Switch the
        // fixture ref synchronously before worktree add can start.
        const originalMkdir = nodeFs.mkdir;
        const spy = vi.spyOn(nodeFs, "mkdir").mockImplementation(async (...args) => {
          const result = await originalMkdir(...args);
          if (String(args[0]) === join(tempDir, "pig-worktrees")) {
            switched = true;
            if (refKind === "branch") {
              git(repoRoot, ["update-ref", "refs/heads/selected", movedCommit]);
            } else {
              git(repoRoot, ["checkout", "--detach", movedCommit]);
            }
          }
          return result;
        });
        syncBuiltinESMExports();
        restoreMkdir = () => {
          spy.mockRestore();
          syncBuiltinESMExports();
        };

        // Reload after installing the spy so the module captures the intercepted mkdir.
        vi.resetModules();
        const { createNodeExecutionCheckoutGitClient: createClient } = await import("./execution-checkout");
        await createClient().addDetachedWorktree({
          repoRoot,
          checkoutRoot,
          sessionId: "session-1",
          projectRelativePath: "project",
          ...(refKind === "branch" ? { baseRef: "selected" } : {}),
        });

        expect(switched).toBe(true);
        expect(revParse(checkoutRoot, "HEAD")).toBe(validatedCommit);
      } finally {
        restoreMkdir?.();
        await rm(tempDir, { recursive: true, force: true });
      }
    },
    15000,
  );

  // The draft lists remote-only branches by their short name, which git
  // itself cannot resolve under --detach.
  it("resolves a remote-only base branch to its remote-tracking ref", async () => {
    const { tempDir, repoRoot } = await createRepo();
    await commitOnNewBranch(repoRoot, "remote-feat");
    const remoteCommit = revParse(repoRoot, "remote-feat");
    git(repoRoot, ["update-ref", "refs/remotes/origin/remote-feat", remoteCommit]);
    git(repoRoot, ["branch", "-D", "remote-feat"]);
    const checkoutRoot = join(tempDir, "pig-worktrees", "session-1");

    await createNodeExecutionCheckoutGitClient().addDetachedWorktree({
      repoRoot,
      checkoutRoot,
      sessionId: "session-1",
      baseRef: "remote-feat",
    });

    expect(revParse(checkoutRoot, "HEAD")).toBe(remoteCommit);
  });
});
