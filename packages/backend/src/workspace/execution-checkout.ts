import { execFile } from "node:child_process";
import { mkdir, realpath, stat } from "node:fs/promises";
import { dirname, join, parse, sep } from "node:path";
import { promisify } from "node:util";
import type { ExecutionCheckoutGitClient } from "@pace/core";
import { resolveBranchStartPoint } from "./session-changes";

const execFileAsync = promisify(execFile);

// realpath returns filesystem-resolved names. Compare components exactly so a
// case-sensitive NTFS directory cannot be mistaken for a differently cased sibling.
function canonicalRelativePath(parent: string, child: string) {
  const parentRoot = parse(parent).root;
  const childRoot = parse(child).root;
  const rootKey = (root: string) => process.platform === "win32"
    ? root.replace(/[A-Z]/g, (letter) => letter.toLowerCase())
    : root;
  const parentParts = parent.slice(parentRoot.length).split(sep).filter(Boolean);
  const childParts = child.slice(childRoot.length).split(sep).filter(Boolean);
  if (
    rootKey(parentRoot) !== rootKey(childRoot) ||
    parentParts.length > childParts.length ||
    parentParts.some((part, index) => part !== childParts[index])
  ) {
    throw new Error(`Project root must be inside repo root: ${child}`);
  }
  return childParts.slice(parentParts.length).join("/") || ".";
}

async function gitTopLevel(path: string) {
  const { stdout } = await execFileAsync("git", ["-C", path, "rev-parse", "--show-toplevel"], {
    env: { ...process.env, LC_ALL: "C" },
  });
  if (process.platform === "win32" && stdout.endsWith("\r\n")) return stdout.slice(0, -2);
  return stdout.endsWith("\n") ? stdout.slice(0, -1) : stdout;
}

export function createNodeExecutionCheckoutGitClient(): ExecutionCheckoutGitClient {
  return {
    async resolveGitProject({ repoRoot, projectRoot }) {
      const candidate = repoRoot ?? projectRoot;
      let gitRoot: string;
      try {
        gitRoot = await gitTopLevel(candidate);
      } catch (error) {
        if (/^fatal: not a git repository \(or any of the parent directories\): \.git$/.test(stderrFromError(error))) {
          return null;
        }
        throw error;
      }

      const [canonicalCandidate, canonicalProject, canonicalRepo] = await Promise.all([
        realpath(candidate), realpath(projectRoot), realpath(gitRoot),
      ]);
      canonicalRelativePath(canonicalCandidate, canonicalProject);
      const projectRelativePath = canonicalRelativePath(canonicalRepo, canonicalProject);
      const projectGitRoot = await realpath(await gitTopLevel(canonicalProject));
      if (canonicalRelativePath(canonicalRepo, projectGitRoot) !== ".") {
        throw new Error(`Project root must be inside repo root: ${canonicalProject}`);
      }
      return { repoRoot: canonicalRepo, projectRoot: canonicalProject, projectRelativePath };
    },

    async isGitRepository(repoRoot) {
      try {
        const { stdout } = await execFileAsync("git", [
          "-C",
          repoRoot,
          "rev-parse",
          "--is-inside-work-tree",
        ]);

        return stdout.trim() === "true";
      } catch {
        return false;
      }
    },

    async addDetachedWorktree(input) {
      if (!input.sessionId.trim()) {
        throw new Error("session id is required to create a worktree");
      }

      const startPoint = input.baseRef
        ? await resolveBranchStartPoint(input.repoRoot, input.baseRef)
        : "HEAD";
      const { stdout } = await execFileAsync("git", [
        "-C", input.repoRoot, "rev-parse", "--verify", `${startPoint}^{commit}`,
      ]);
      const commitOid = stdout.trim();
      const projectPath = input.projectRelativePath ?? ".";
      if (projectPath !== "." && (
        (process.platform === "win32" && projectPath.includes("\\")) ||
        projectPath.split("/").some((part) => !part || part === "." || part === "..")
      )) {
        throw new Error(`Invalid project relative path: ${projectPath}`);
      }
      if (projectPath !== ".") {
        let objectType: string;
        try {
          const { stdout } = await execFileAsync("git", [
            "-C", input.repoRoot, "cat-file", "-t", `${commitOid}:${projectPath}`,
          ]);
          objectType = stdout.trim();
        } catch {
          throw new Error(`Project directory "${projectPath}" does not exist in selected Git revision ${startPoint}`);
        }
        if (objectType !== "tree") {
          throw new Error(`Project directory "${projectPath}" does not exist in selected Git revision ${startPoint}`);
        }
      }

      await mkdir(dirname(input.checkoutRoot), { recursive: true });
      try {
        // Reserve the exact path atomically: Git otherwise accepts an existing
        // empty directory, which may belong to the user or another session.
        await mkdir(input.checkoutRoot);
      } catch (error) {
        throw new Error(`git worktree add failed: cannot reserve checkout path ${input.checkoutRoot}: ${stderrFromError(error)}`);
      }

      try {
        await execFileAsync("git", [
          "-C",
          input.repoRoot,
          "worktree",
          "add",
          "--detach",
          input.checkoutRoot,
          commitOid,
        ]);
      } catch (error) {
        throw new Error(`git worktree add failed: ${stderrFromError(error)}. Check retained path: ${input.checkoutRoot}`);
      }

      try {
        const cwd = join(input.checkoutRoot, ...projectPath.split("/"));
        if (!(await stat(cwd)).isDirectory()) throw new Error("not a directory");
        canonicalRelativePath(await realpath(input.checkoutRoot), await realpath(cwd));
      } catch {
        // Hooks or concurrent changes may have altered this worktree. Never
        // remove it automatically; it may contain user data.
        throw new Error(`Project directory "${projectPath}" is unavailable in the new worktree. Worktree retained at: ${input.checkoutRoot}`);
      }
    },
  };
}

function stderrFromError(error: unknown) {
  if (error && typeof error === "object" && "stderr" in error) {
    const stderr = String((error as { stderr?: unknown }).stderr ?? "").trim();
    if (stderr) {
      return stderr;
    }
  }

  return error instanceof Error ? error.message : String(error);
}
