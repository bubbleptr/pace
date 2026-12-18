import { execFile } from "node:child_process";
import { access, chmod, mkdir, mkdtemp, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { createNodeExecutionCheckoutGitClient } from "../../../../../packages/backend/src/workspace/execution-checkout";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createExecutionCheckoutManager,
  markExecutionCheckoutCleanupCandidate,
  promoteExecutionCheckout,
} from "@/entities/checkout/execution-checkout";

const execFileAsync = promisify(execFile);
const tempRoots: string[] = [];

async function git(cwd: string, args: string[]) {
  const { stdout } = await execFileAsync("git", args, { cwd });

  return stdout.trim();
}

async function pathExists(path: string) {
  try {
    await access(path);

    return true;
  } catch {
    return false;
  }
}

async function createMonorepoFixture() {
  const root = await mkdtemp(join(tmpdir(), "pig-checkout-"));
  tempRoots.push(root);
  const repoRoot = join(root, "repo");
  const projectRoot = join(repoRoot, "packages", "web");

  await mkdir(projectRoot, { recursive: true });
  await writeFile(join(repoRoot, "README.md"), "Pig checkout fixture\n");
  await writeFile(join(projectRoot, "package.json"), "{\"name\":\"web\"}\n");
  await git(root, ["init", "--initial-branch=main", "repo"]);
  await git(repoRoot, ["config", "user.name", "Pig Test"]);
  await git(repoRoot, ["config", "user.email", "pig@example.com"]);
  await git(repoRoot, ["add", "."]);
  await git(repoRoot, ["commit", "-m", "init"]);

  return {
    root,
    repoRoot,
    projectRoot,
    worktreesRoot: join(root, "pig-managed-worktrees"),
  };
}

describe("Execution Checkout manager", () => {
  afterEach(async () => {
    await Promise.all(tempRoots.splice(0).map((root) => rm(root, { force: true, recursive: true })));
  });

  it("maps mixed Windows paths case-insensitively in foreground checkouts", async () => {
    const manager = createExecutionCheckoutManager();
    const checkout = await manager.prepareCheckout({
      sessionId: "local",
      strategy: "foreground-local",
      project: { id: "web", repoRoot: "C:\\Code\\Repo\\", projectRoot: "c:/code/REPO/packages/./Web" },
    });

    expect(checkout).toMatchObject({
      root: "C:\\Code\\Repo",
      projectRoot: "c:/code/REPO/packages/Web",
      projectRelativePath: "packages/Web",
      runtimeCwd: "c:/code/REPO/packages/Web",
    });
  });

  it.each([
    ["C:/i\u0307", "C:/\u0130/foo"],
    ["C:/\u0130", "C:/i\u0307/foo"],
  ])("does not conflate length-changing Unicode case mappings: %s and %s", async (repoRoot, projectRoot) => {
    await expect(createExecutionCheckoutManager().prepareCheckout({
      sessionId: "unicode",
      strategy: "foreground-local",
      project: { id: "unicode", repoRoot, projectRoot },
    })).rejects.toThrow("Project root must be inside repo root");
  });

  it("propagates security errors from direct legacy Git clients", async () => {
    const manager = createExecutionCheckoutManager({
      gitClient: {
        isGitRepository: async () => { throw new Error("permission denied"); },
        addDetachedWorktree: async () => { throw new Error("must not create a worktree"); },
      },
    });
    await expect(manager.prepareCheckout({
      sessionId: "legacy-error", strategy: "background-managed",
      project: { id: "legacy-error", repoRoot: "/repo", projectRoot: "/repo" },
    })).rejects.toThrow("permission denied");
  });

  it("maps a nested Windows project into the default managed worktree", async () => {
    const addDetachedWorktree = vi.fn(async () => {});
    const manager = createExecutionCheckoutManager({
      gitClient: { isGitRepository: async () => true, addDetachedWorktree },
    });
    const checkout = await manager.prepareCheckout({
      sessionId: "session-1",
      strategy: "background-managed",
      project: { id: "web", repoRoot: "D:\\code\\repo", projectRoot: "d:\\CODE\\repo\\packages\\web" },
      baseRef: "main",
    });

    expect(checkout).toMatchObject({
      mode: "managed-worktree",
      projectRelativePath: "packages/web",
      root: "D:\\code\\.pig-worktrees\\repo\\session-1",
      runtimeCwd: "D:\\code\\.pig-worktrees\\repo\\session-1\\packages\\web",
    });
    expect(addDetachedWorktree).toHaveBeenCalledWith({
      repoRoot: "D:\\code\\repo",
      checkoutRoot: checkout.root,
      sessionId: "session-1",
      projectRelativePath: "packages/web",
      baseRef: "main",
    });
  });

  it("preserves UNC share roots and clamps parent traversal for managed checkouts", async () => {
    const manager = createExecutionCheckoutManager({
      gitClient: { isGitRepository: async () => true, addDetachedWorktree: async () => {} },
    });
    const checkout = await manager.prepareCheckout({
      sessionId: "unc",
      strategy: "background-managed",
      project: { id: "unc", repoRoot: "\\\\Server\\Share\\..", projectRoot: "//server/share/../Apps/Web" },
    });

    expect(checkout).toMatchObject({
      repoRoot: "\\\\Server\\Share",
      projectRoot: "//server/share/Apps/Web",
      projectRelativePath: "Apps/Web",
      root: "\\\\Server\\Share\\.pig-worktrees\\Share\\unc",
      runtimeCwd: "\\\\Server\\Share\\.pig-worktrees\\Share\\unc\\Apps\\Web",
    });
  });

  it.each([
    { repoRoot: "C:\\", projectRoot: "c:\\..\\App", relative: "App" },
    { repoRoot: "/", projectRoot: "/../App", relative: "App" },
    { repoRoot: "C:\\", projectRoot: "c:/", relative: "." },
  ])("keeps root containment for $repoRoot and $projectRoot", async ({ repoRoot, projectRoot, relative }) => {
    const checkout = await createExecutionCheckoutManager().prepareCheckout({
      sessionId: "root",
      strategy: "foreground-local",
      project: { id: "root", repoRoot, projectRoot },
    });
    expect(checkout.projectRelativePath).toBe(relative);
  });

  it.each([
    { repoRoot: "C:\\", projectRoot: "c:\\Apps", root: "C:\\.pig-worktrees\\C\\root", cwd: "C:\\.pig-worktrees\\C\\root\\Apps" },
    { repoRoot: "/", projectRoot: "/Apps", root: "/.pig-worktrees/root/root", cwd: "/.pig-worktrees/root/root/Apps" },
    { repoRoot: "/code/repo", projectRoot: "/code/repo/apps/web", root: "/code/.pig-worktrees/repo/root", cwd: "/code/.pig-worktrees/repo/root/apps/web" },
  ])("builds the default worktree from $repoRoot", async ({ repoRoot, projectRoot, root, cwd }) => {
    const manager = createExecutionCheckoutManager({
      gitClient: { isGitRepository: async () => true, addDetachedWorktree: async () => {} },
    });
    const checkout = await manager.prepareCheckout({
      sessionId: "root",
      strategy: "background-managed",
      project: { id: "root", repoRoot, projectRoot },
    });
    expect(checkout.root).toBe(root);
    expect(checkout.runtimeCwd).toBe(cwd);
  });

  it.each([
    ["C:\\repo", "D:\\repo\\app"],
    ["C:\\repo", "c:\\repo-other\\app"],
    ["\\\\server\\share", "\\\\server\\other\\app"],
    ["/", "//server/share/app"],
    ["/Repo", "/repo/app"],
    ["/repo", "/repo-other/app"],
  ])("rejects project %s outside root %s", async (repoRoot, projectRoot) => {
    await expect(createExecutionCheckoutManager().prepareCheckout({
      sessionId: "outside",
      strategy: "foreground-local",
      project: { id: "outside", repoRoot, projectRoot },
    })).rejects.toThrow("Project root must be inside repo root");
  });

  it("keeps Chat checkout local without probing Git on Windows", async () => {
    const isGitRepository = vi.fn(async () => true);
    const addDetachedWorktree = vi.fn(async () => {});
    const resolveGitProject = vi.fn(async () => null);
    const manager = createExecutionCheckoutManager({ gitClient: { isGitRepository, addDetachedWorktree, resolveGitProject } });
    const checkout = await manager.prepareCheckout({
      sessionId: "chat",
      strategy: "background-managed",
      project: { id: "chat", repoRoot: "C:\\parent", projectRoot: "C:\\parent\\chat\\..\\chat" },
      skipGit: true,
    });
    expect(checkout).toMatchObject({
      mode: "foreground-local",
      root: "C:\\parent\\chat",
      runtimeCwd: "C:\\parent\\chat",
      projectRelativePath: ".",
    });
    expect(checkout.repoRoot).toBeUndefined();
    expect(isGitRepository).not.toHaveBeenCalled();
    expect(resolveGitProject).not.toHaveBeenCalled();
    expect(addDetachedWorktree).not.toHaveBeenCalled();
  });

  it.each([true, false])("maps a selected Git subdirectory into its actual repository worktree (explicit repo: %s)", async (explicitRepo) => {
    const fixture = await createMonorepoFixture();
    const manager = createExecutionCheckoutManager({
      gitClient: createNodeExecutionCheckoutGitClient(),
    });
    const checkout = await manager.prepareCheckout({
      sessionId: "nested",
      strategy: "background-managed",
      project: { id: "web", repoRoot: explicitRepo ? fixture.projectRoot : undefined, projectRoot: fixture.projectRoot },
    });
    expect(checkout.projectRelativePath).toBe("packages/web");
    expect(checkout.repoRoot).toBe(await realpath(fixture.repoRoot));
    expect(checkout.root).toBe(join(fixture.root, ".pig-worktrees", "repo", "nested"));
    expect(checkout.runtimeCwd).toBe(join(checkout.root, "packages", "web"));
    await expect(pathExists(join(checkout.runtimeCwd, "package.json"))).resolves.toBe(true);
  }, 15000);

  it("rejects an older base without the selected project before creating a worktree", async () => {
    const fixture = await createMonorepoFixture();
    await git(fixture.repoRoot, ["checkout", "-b", "without-web"]);
    await git(fixture.repoRoot, ["rm", "-r", "packages/web"]);
    await git(fixture.repoRoot, ["commit", "-m", "remove web"]);
    await git(fixture.repoRoot, ["checkout", "main"]);
    const root = join(fixture.worktreesRoot, "older");
    await expect(createExecutionCheckoutManager({
      worktreesRoot: fixture.worktreesRoot,
      gitClient: createNodeExecutionCheckoutGitClient(),
    }).prepareCheckout({
      sessionId: "older", strategy: "background-managed", baseRef: "without-web",
      project: { id: "web", repoRoot: fixture.repoRoot, projectRoot: fixture.projectRoot },
    })).rejects.toThrow('Project directory "packages/web" does not exist in selected Git revision');
    expect(await pathExists(root)).toBe(false);
  }, 30000);

  it("rejects untracked project directories without touching an existing checkout path", async () => {
    const fixture = await createMonorepoFixture();
    const projectRoot = join(fixture.repoRoot, "untracked");
    const existingRoot = join(fixture.worktreesRoot, "existing");
    await mkdir(projectRoot);
    await mkdir(existingRoot, { recursive: true });
    await writeFile(join(existingRoot, "keep.txt"), "user data");
    await expect(createExecutionCheckoutManager({
      worktreesRoot: fixture.worktreesRoot,
      gitClient: createNodeExecutionCheckoutGitClient(),
    }).prepareCheckout({
      sessionId: "existing", strategy: "background-managed",
      project: { id: "untracked", repoRoot: fixture.repoRoot, projectRoot },
    })).rejects.toThrow('Project directory "untracked" does not exist in selected Git revision');
    expect(await pathExists(join(existingRoot, "keep.txt"))).toBe(true);
  }, 30000);

  it("reports a retained worktree if a checkout hook removes the project and modifies files", async () => {
    const fixture = await createMonorepoFixture();
    const hook = join(fixture.repoRoot, ".git", "hooks", "post-checkout");
    await writeFile(hook, "#!/bin/sh\nrm -rf packages/web\nprintf 'preserve' > keep.txt\n");
    await chmod(hook, 0o755);
    const root = join(fixture.worktreesRoot, "hooked");
    await expect(createExecutionCheckoutManager({
      worktreesRoot: fixture.worktreesRoot,
      gitClient: createNodeExecutionCheckoutGitClient(),
    }).prepareCheckout({
      sessionId: "hooked", strategy: "background-managed",
      project: { id: "web", repoRoot: fixture.repoRoot, projectRoot: fixture.projectRoot },
    })).rejects.toThrow(root);
    expect(await pathExists(join(root, "keep.txt"))).toBe(true);
  }, 30000);

  it("rejects a project inside a different nested Git repository", async () => {
    const fixture = await createMonorepoFixture();
    await git(fixture.projectRoot, ["init"]);
    await expect(createExecutionCheckoutManager({ gitClient: createNodeExecutionCheckoutGitClient() }).prepareCheckout({
      sessionId: "nested-repo",
      strategy: "background-managed",
      project: { id: "nested-repo", repoRoot: fixture.repoRoot, projectRoot: fixture.projectRoot },
    })).rejects.toThrow("Project root must be inside repo root");
  }, 15000);

  it("rejects a project symlink whose real target is outside the repository", async (context) => {
    const fixture = await createMonorepoFixture();
    const outside = join(fixture.root, "outside");
    const link = join(fixture.repoRoot, "external-link");
    await mkdir(outside);
    try {
      await symlink(outside, link, process.platform === "win32" ? "junction" : "dir");
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && (error.code === "EPERM" || error.code === "EACCES")) {
        context.skip();
        return;
      }
      throw error;
    }
    await expect(createExecutionCheckoutManager({ gitClient: createNodeExecutionCheckoutGitClient() }).prepareCheckout({
      sessionId: "symlink",
      strategy: "background-managed",
      project: { id: "symlink", repoRoot: fixture.repoRoot, projectRoot: link },
    })).rejects.toThrow("Project root must be inside repo root");
  }, 15000);

  it("keeps a non-Git directory local when using the real backend client", async () => {
    const root = await mkdtemp(join(tmpdir(), "pig-checkout-nongit-"));
    tempRoots.push(root);
    const checkout = await createExecutionCheckoutManager({ gitClient: createNodeExecutionCheckoutGitClient() }).prepareCheckout({
      sessionId: "nongit",
      strategy: "background-managed",
      project: { id: "nongit", projectRoot: root },
    });
    expect(checkout).toMatchObject({ mode: "foreground-local", runtimeCwd: root, projectRelativePath: "." });
    expect(checkout.repoRoot).toBeUndefined();
  });

  it.skipIf(process.platform !== "win32")("resolves case aliases on ordinary NTFS through the Git client", async () => {
    const fixture = await createMonorepoFixture();
    const alias = join(fixture.root, "REPO");
    expect(await realpath(alias)).toBe(await realpath(fixture.repoRoot));
    const checkout = await createExecutionCheckoutManager({
      gitClient: createNodeExecutionCheckoutGitClient(),
    }).prepareCheckout({
      sessionId: "alias",
      strategy: "background-managed",
      project: { id: "alias", repoRoot: alias, projectRoot: join(alias, "packages", "web") },
    });
    expect(checkout.repoRoot).toBe(await realpath(fixture.repoRoot));
    expect(checkout.projectRelativePath).toBe("packages/web");
    expect(checkout.runtimeCwd).toBe(join(fixture.root, ".pig-worktrees", "repo", "alias", "packages", "web"));
  }, 15000);

  it.skipIf(process.platform !== "win32")("does not equate distinct case-sensitive NTFS directories", async (context) => {
    const root = await mkdtemp(join(tmpdir(), "pig-checkout-case-"));
    tempRoots.push(root);
    try {
      await execFileAsync("fsutil", ["file", "setCaseSensitiveInfo", root, "enable"]);
    } catch (error) {
      if (!/access is denied|permission|administrator|拒绝访问|权限/i.test(String(error))) throw error;
      console.warn(`Case-sensitive NTFS permission unavailable: ${String(error)}`);
      context.skip();
      return;
    }
    const repoRoot = join(root, "Repo");
    const projectRoot = join(root, "repo");
    await mkdir(repoRoot);
    await mkdir(projectRoot);
    expect(await realpath(repoRoot)).not.toBe(await realpath(projectRoot));
    await git(repoRoot, ["init"]);
    const manager = createExecutionCheckoutManager({
      gitClient: createNodeExecutionCheckoutGitClient(),
    });
    await expect(manager.prepareCheckout({
      sessionId: "case-sensitive",
      strategy: "background-managed",
      project: { id: "case-sensitive", repoRoot, projectRoot },
    })).rejects.toThrow("Project root must be inside repo root");
  }, 15000);

  it("creates a detached Pig-managed worktree for background concurrent Git Sessions", async () => {
    const fixture = await createMonorepoFixture();
    const manager = createExecutionCheckoutManager({
      worktreesRoot: fixture.worktreesRoot,
      gitClient: {
        async isGitRepository(repoRoot) {
          await git(repoRoot, ["rev-parse", "--show-toplevel"]);

          return true;
        },
        async addDetachedWorktree({ repoRoot, checkoutRoot }) {
          await mkdir(dirname(checkoutRoot), { recursive: true });
          await git(repoRoot, ["worktree", "add", "--detach", checkoutRoot, "HEAD"]);
        },
      },
    });

    const checkout = await manager.prepareCheckout({
      sessionId: "session-42",
      strategy: "background-managed",
      project: {
        id: "web",
        repoRoot: fixture.repoRoot,
        projectRoot: fixture.projectRoot,
      },
      now: () => "2026-06-27T08:00:00.000Z",
    });

    expect(checkout).toMatchObject({
      mode: "managed-worktree",
      root: join(fixture.worktreesRoot, "session-42"),
      repoRoot: fixture.repoRoot,
      projectRoot: fixture.projectRoot,
      projectRelativePath: "packages/web",
      executionCheckoutRoot: join(fixture.worktreesRoot, "session-42"),
      diffRoot: join(fixture.worktreesRoot, "session-42"),
      runtimeCwd: join(fixture.worktreesRoot, "session-42", "packages", "web"),
      sessionBound: true,
      disposable: true,
      cleanupCandidate: false,
      permanent: false,
      createdAt: "2026-06-27T08:00:00.000Z",
    });
    await expect(pathExists(join(checkout.runtimeCwd, "package.json"))).resolves.toBe(true);
    await expect(git(fixture.repoRoot, ["worktree", "list", "--porcelain"])).resolves.toContain(
      checkout.executionCheckoutRoot?.replace(/\\/g, "/"),
    );
  });

  it("keeps foreground or explicit path Sessions on the local checkout", async () => {
    const fixture = await createMonorepoFixture();
    const manager = createExecutionCheckoutManager({
      worktreesRoot: fixture.worktreesRoot,
    });

    const checkout = await manager.prepareCheckout({
      sessionId: "session-local",
      strategy: "foreground-local",
      project: {
        id: "web",
        repoRoot: fixture.repoRoot,
        projectRoot: fixture.projectRoot,
      },
      now: () => "2026-06-27T08:00:00.000Z",
    });

    expect(checkout).toMatchObject({
      mode: "foreground-local",
      root: fixture.repoRoot,
      repoRoot: fixture.repoRoot,
      projectRoot: fixture.projectRoot,
      projectRelativePath: "packages/web",
      executionCheckoutRoot: fixture.repoRoot,
      diffRoot: fixture.repoRoot,
      runtimeCwd: fixture.projectRoot,
      sessionBound: false,
      disposable: false,
      cleanupCandidate: false,
      permanent: true,
    });
  });

  it("uses the Project directory as foreground checkout for non-Git Projects", async () => {
    const manager = createExecutionCheckoutManager();

    const checkout = await manager.prepareCheckout({
      sessionId: "session-notes",
      strategy: "background-managed",
      project: {
        id: "notes",
        projectRoot: "/Users/void/Documents/notes-without-git",
      },
      now: () => "2026-06-30T08:00:00.000Z",
    });

    expect(checkout).toMatchObject({
      mode: "foreground-local",
      root: "/Users/void/Documents/notes-without-git",
      projectRoot: "/Users/void/Documents/notes-without-git",
      projectRelativePath: ".",
      executionCheckoutRoot: "/Users/void/Documents/notes-without-git",
      runtimeCwd: "/Users/void/Documents/notes-without-git",
      sessionBound: false,
      disposable: false,
      permanent: true,
    });
    expect(checkout.repoRoot).toBeUndefined();
    expect(checkout.diffRoot).toBeUndefined();
  });

  it("detects a Git repo from the Project directory when no repoRoot is supplied", async () => {
    const fixture = await createMonorepoFixture();
    const manager = createExecutionCheckoutManager({
      worktreesRoot: fixture.worktreesRoot,
      gitClient: {
        async isGitRepository(repoRoot) {
          await git(repoRoot, ["rev-parse", "--show-toplevel"]);

          return true;
        },
        async addDetachedWorktree({ repoRoot, checkoutRoot }) {
          await mkdir(dirname(checkoutRoot), { recursive: true });
          await git(repoRoot, ["worktree", "add", "--detach", checkoutRoot, "HEAD"]);
        },
      },
    });

    const checkout = await manager.prepareCheckout({
      sessionId: "session-registry-root",
      strategy: "background-managed",
      project: {
        id: "repo",
        projectRoot: fixture.repoRoot,
      },
      now: () => "2026-06-30T08:00:00.000Z",
    });

    expect(checkout).toMatchObject({
      mode: "managed-worktree",
      root: join(fixture.worktreesRoot, "session-registry-root"),
      repoRoot: fixture.repoRoot,
      projectRoot: fixture.repoRoot,
      projectRelativePath: ".",
      runtimeCwd: join(fixture.worktreesRoot, "session-registry-root"),
    });
  });

  it("clears an explicit repoRoot when Git validation rejects the directory", async () => {
    const manager = createExecutionCheckoutManager({
      gitClient: {
        async isGitRepository() {
          return false;
        },
        async addDetachedWorktree() {
          throw new Error("Should not create a worktree for non-Git Projects.");
        },
      },
    });

    const checkout = await manager.prepareCheckout({
      sessionId: "session-notes",
      strategy: "background-managed",
      project: {
        id: "notes",
        repoRoot: "/Users/void/Documents/notes-without-git",
        projectRoot: "/Users/void/Documents/notes-without-git",
      },
      now: () => "2026-06-30T08:00:00.000Z",
    });

    expect(checkout).toMatchObject({
      mode: "foreground-local",
      root: "/Users/void/Documents/notes-without-git",
      projectRoot: "/Users/void/Documents/notes-without-git",
      projectRelativePath: ".",
      runtimeCwd: "/Users/void/Documents/notes-without-git",
      sessionBound: false,
      permanent: true,
    });
    expect(checkout.repoRoot).toBeUndefined();
    expect(checkout.diffRoot).toBeUndefined();
  });

  it("retains managed worktrees after completion and only marks disposable ones as cleanup candidates", async () => {
    const fixture = await createMonorepoFixture();
    const manager = createExecutionCheckoutManager({
      worktreesRoot: fixture.worktreesRoot,
      gitClient: {
        async isGitRepository() {
          return true;
        },
        async addDetachedWorktree({ repoRoot, checkoutRoot }) {
          await mkdir(dirname(checkoutRoot), { recursive: true });
          await git(repoRoot, ["worktree", "add", "--detach", checkoutRoot, "HEAD"]);
        },
      },
    });
    const managed = await manager.prepareCheckout({
      sessionId: "session-retained",
      strategy: "background-managed",
      project: {
        id: "web",
        repoRoot: fixture.repoRoot,
        projectRoot: fixture.projectRoot,
      },
      now: () => "2026-06-27T08:00:00.000Z",
    });

    const cleanupCandidate = markExecutionCheckoutCleanupCandidate(managed, {
      occurredAt: "2026-06-27T09:00:00.000Z",
    });
    const permanent = promoteExecutionCheckout(cleanupCandidate, {
      occurredAt: "2026-06-27T10:00:00.000Z",
    });
    const afterArchive = markExecutionCheckoutCleanupCandidate(permanent, {
      occurredAt: "2026-06-27T11:00:00.000Z",
    });

    expect(cleanupCandidate).toMatchObject({
      cleanupCandidate: true,
      cleanupMarkedAt: "2026-06-27T09:00:00.000Z",
      permanent: false,
    });
    await expect(pathExists(managed.root)).resolves.toBe(true);
    expect(permanent).toMatchObject({
      cleanupCandidate: false,
      disposable: false,
      permanent: true,
      promotedAt: "2026-06-27T10:00:00.000Z",
    });
    expect(afterArchive.cleanupCandidate).toBe(false);
  });
});
