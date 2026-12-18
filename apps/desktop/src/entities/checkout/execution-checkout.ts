import type { ExecutionCheckout } from "@/entities/runtime/pi-runtime-bridge";
import type { ExecutionCheckoutGitClient } from "@pace/core";

export type { ExecutionCheckoutGitClient } from "@pace/core";

export type ProjectExecutionTarget = {
  id: string;
  repoRoot?: string;
  projectRoot: string;
};

type GitProjectExecutionTarget = ProjectExecutionTarget & {
  repoRoot: string;
  projectRelativePath?: string;
};

export type ExecutionCheckoutStrategy = "foreground-local" | "background-managed";

export type PrepareExecutionCheckoutInput = {
  sessionId: string;
  strategy: ExecutionCheckoutStrategy;
  project: ProjectExecutionTarget;
  now?: () => string;
  /** Chat folders must not inherit a parent Git repo as their checkout. */
  skipGit?: boolean;
  /** Branch a managed worktree starts from; ignored by local checkouts. */
  baseRef?: string;
};

export type ExecutionCheckoutManager = {
  prepareCheckout(input: PrepareExecutionCheckoutInput): Promise<ExecutionCheckout>;
};

export type ExecutionCheckoutManagerOptions = {
  worktreesRoot?: string;
  gitClient?: ExecutionCheckoutGitClient;
};

export type ExecutionCheckoutLifecycleEvent = {
  occurredAt: string;
};

// Keep the input's Windows separator for native paths, but compare through a
// slash-based representation and expose slash-separated relative paths.
function isWindowsPath(path: string) {
  return /^[a-zA-Z]:[\\/]/.test(path) || path.startsWith("\\\\") || path.startsWith("//");
}

function slashPath(path: string) {
  return isWindowsPath(path) ? path.replace(/\\/g, "/") : path;
}

function pathRoot(path: string) {
  const drive = /^[a-zA-Z]:\//.exec(path);
  if (drive) return drive[0];
  const unc = /^\/\/([^/]+)\/([^/]+)(?:\/|$)/.exec(path);
  if (unc) return `//${unc[1]}/${unc[2]}`;
  return path.startsWith("/") ? "/" : "";
}

function normalizePath(path: string) {
  const windows = isWindowsPath(path);
  const separator = windows && path.includes("\\") ? "\\" : "/";
  const candidate = slashPath(path);
  const root = pathRoot(candidate);
  const normalizedParts: string[] = [];

  for (const part of candidate.slice(root.length).split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") {
      normalizedParts.pop();
    } else {
      normalizedParts.push(part);
    }
  }

  const suffix = normalizedParts.join("/");
  const normalized = root
    ? root + (suffix ? `${root.endsWith("/") ? "" : "/"}${suffix}` : "")
    : suffix || ".";
  return separator === "\\" ? normalized.replace(/\//g, "\\") : normalized;
}

function joinPaths(...parts: string[]) {
  const [first = "", ...rest] = parts;
  const separator = isWindowsPath(first) && first.includes("\\") ? "\\" : "/";
  const joined = [first, ...rest].filter(Boolean).reduce(
    (path, part) => path ? `${path}${path.endsWith(separator) ? "" : separator}${part}` : part,
    "",
  );
  return normalizePath(joined);
}

function parentPath(path: string) {
  const normalized = normalizePath(path);
  const slash = slashPath(normalized);
  const root = pathRoot(slash);
  if (slash === root) return normalized;
  const index = slash.lastIndexOf("/");
  const parent = index < root.length ? root : slash.slice(0, index);
  return normalized.includes("\\") && isWindowsPath(normalized)
    ? parent.replace(/\//g, "\\")
    : parent || "/";
}

function basename(path: string) {
  const normalized = slashPath(normalizePath(path));
  if (normalized === "/") return "root";
  if (/^[a-zA-Z]:\/$/.test(normalized)) return normalized[0];
  return normalized.slice(normalized.lastIndexOf("/") + 1);
}

// ASCII folding preserves string offsets; Unicode filesystem equivalence needs
// a filesystem-aware check rather than JavaScript's expansive lowercasing.
function windowsPathKey(path: string) {
  return path.replace(/[A-Z]/g, (letter) => letter.toLowerCase());
}

function relativePathInside(parent: string, child: string) {
  const normalizedParent = slashPath(normalizePath(parent));
  const normalizedChild = slashPath(normalizePath(child));
  const windows = isWindowsPath(normalizedParent);
  const childWindows = isWindowsPath(normalizedChild);
  const parentRoot = pathRoot(normalizedParent);
  const childRoot = pathRoot(normalizedChild);
  if (
    windows !== childWindows ||
    (windows ? windowsPathKey(parentRoot) !== windowsPathKey(childRoot) : parentRoot !== childRoot)
  ) {
    throw new Error(`Project root must be inside repo root: ${normalizedChild}`);
  }
  const parentKey = windows ? windowsPathKey(normalizedParent) : normalizedParent;
  const childKey = windows ? windowsPathKey(normalizedChild) : normalizedChild;

  if (childKey === parentKey) return ".";
  const prefix = normalizedParent.endsWith("/") ? normalizedParent : `${normalizedParent}/`;
  const prefixKey = windows ? windowsPathKey(prefix) : prefix;
  if (!childKey.startsWith(prefixKey)) {
    throw new Error(`Project root must be inside repo root: ${normalizedChild}`);
  }
  return normalizedChild.slice(prefix.length);
}

function checkoutRuntimeCwd(executionCheckoutRoot: string, projectRelativePath: string) {
  if (projectRelativePath === ".") {
    return executionCheckoutRoot;
  }

  return joinPaths(executionCheckoutRoot, projectRelativePath);
}

function sanitizeSessionId(sessionId: string) {
  return sessionId.replace(/[^a-zA-Z0-9._-]+/g, "-");
}

function defaultWorktreesRoot(repoRoot: string) {
  return joinPaths(parentPath(repoRoot), ".pig-worktrees", basename(repoRoot));
}

function localCheckout(input: {
  project: ProjectExecutionTarget;
  projectRelativePath: string;
  now: () => string;
}): ExecutionCheckout {
  const projectRoot = normalizePath(input.project.projectRoot);
  const repoRoot = input.project.repoRoot
    ? normalizePath(input.project.repoRoot)
    : null;
  const root = repoRoot ?? projectRoot;

  return {
    mode: "foreground-local",
    root,
    repoRoot: repoRoot ?? undefined,
    projectRoot,
    projectRelativePath: input.projectRelativePath,
    executionCheckoutRoot: root,
    diffRoot: repoRoot ?? undefined,
    runtimeCwd: projectRoot,
    sessionBound: false,
    disposable: false,
    cleanupCandidate: false,
    permanent: true,
    createdAt: input.now(),
  };
}

async function isGitRepository(
  gitClient: ExecutionCheckoutGitClient | undefined,
  repoRoot: string,
) {
  if (!gitClient) {
    return true;
  }

  return gitClient.isGitRepository(repoRoot);
}

async function resolveGitProject(
  project: ProjectExecutionTarget,
  gitClient: ExecutionCheckoutGitClient | undefined,
): Promise<GitProjectExecutionTarget | { kind: "unsupported" } | null> {
  if (gitClient?.resolveGitProject) {
    const resolved = await gitClient.resolveGitProject({
      repoRoot: project.repoRoot,
      projectRoot: project.projectRoot,
    });
    if (resolved && "kind" in resolved) return resolved;
    return resolved ? { ...project, ...resolved } : null;
  }

  if (project.repoRoot) {
    const canUseRepoRoot = await isGitRepository(gitClient, project.repoRoot);

    return canUseRepoRoot
      ? {
          ...project,
          repoRoot: project.repoRoot,
        }
      : null;
  }

  if (!gitClient) {
    return null;
  }

  const canUseProjectRoot = await isGitRepository(gitClient, project.projectRoot);

  return canUseProjectRoot
    ? {
        ...project,
        repoRoot: project.projectRoot,
      }
    : null;
}

function managedCheckout(input: {
  project: GitProjectExecutionTarget;
  sessionId: string;
  worktreesRoot: string;
  projectRelativePath: string;
  now: () => string;
}): ExecutionCheckout {
  const repoRoot = normalizePath(input.project.repoRoot);
  const projectRoot = normalizePath(input.project.projectRoot);
  const executionCheckoutRoot = joinPaths(input.worktreesRoot, sanitizeSessionId(input.sessionId));

  return {
    mode: "managed-worktree",
    root: executionCheckoutRoot,
    repoRoot,
    projectRoot,
    projectRelativePath: input.projectRelativePath,
    executionCheckoutRoot,
    diffRoot: executionCheckoutRoot,
    runtimeCwd: checkoutRuntimeCwd(executionCheckoutRoot, input.projectRelativePath),
    sessionBound: true,
    disposable: true,
    cleanupCandidate: false,
    permanent: false,
    createdAt: input.now(),
  };
}

export function createExecutionCheckoutManager(
  options: ExecutionCheckoutManagerOptions = {},
): ExecutionCheckoutManager {
  return {
    async prepareCheckout(input) {
      const now = input.now ?? (() => new Date().toISOString());
      const project = {
        ...input.project,
        projectRoot: normalizePath(input.project.projectRoot),
        repoRoot: input.project.repoRoot
          ? normalizePath(input.project.repoRoot)
          : undefined,
      };
      const resolution = input.skipGit
        ? null
        : await resolveGitProject(options.gitClient?.resolveGitProject ? input.project : project, options.gitClient);
      if (resolution && "kind" in resolution && input.strategy === "background-managed") {
        throw new Error("Upgrade the backend to support safe managed worktree creation.");
      }
      const gitProject = resolution && "kind" in resolution ? null : resolution;
      const checkoutProject = gitProject ?? {
        ...project,
        repoRoot: undefined,
      };
      const projectRelativePath = gitProject
        ? gitProject.projectRelativePath ?? relativePathInside(gitProject.repoRoot, gitProject.projectRoot)
        : ".";

      if (input.strategy === "foreground-local") {
        return localCheckout({ project: checkoutProject, projectRelativePath, now });
      }

      if (!gitProject) {
        return localCheckout({ project: checkoutProject, projectRelativePath, now });
      }

      const canUseManagedWorktree = Boolean(options.gitClient);

      if (!canUseManagedWorktree) {
        return localCheckout({ project: checkoutProject, projectRelativePath, now });
      }

      const checkout = managedCheckout({
        project: gitProject,
        sessionId: input.sessionId,
        worktreesRoot: options.worktreesRoot ?? defaultWorktreesRoot(gitProject.repoRoot),
        projectRelativePath,
        now,
      });

      await options.gitClient?.addDetachedWorktree({
        repoRoot: gitProject.repoRoot,
        checkoutRoot: checkout.executionCheckoutRoot ?? checkout.root,
        sessionId: input.sessionId,
        projectRelativePath,
        baseRef: input.baseRef,
      });

      return checkout;
    },
  };
}

export function markExecutionCheckoutCleanupCandidate(
  checkout: ExecutionCheckout,
  event: ExecutionCheckoutLifecycleEvent,
): ExecutionCheckout {
  if (checkout.permanent || checkout.mode === "foreground-local") {
    return {
      ...checkout,
      cleanupCandidate: false,
    };
  }

  return {
    ...checkout,
    cleanupCandidate: true,
    cleanupMarkedAt: event.occurredAt,
  };
}

export function promoteExecutionCheckout(
  checkout: ExecutionCheckout,
  event: ExecutionCheckoutLifecycleEvent,
): ExecutionCheckout {
  return {
    ...checkout,
    disposable: false,
    cleanupCandidate: false,
    permanent: true,
    promotedAt: event.occurredAt,
  };
}
