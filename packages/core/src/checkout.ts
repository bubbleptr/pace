// Execution checkout port — the Git capability the utilityProcess backend
// implements and the checkout manager depends on.

export type ExecutionCheckoutGitClient = {
  isGitRepository(repoRoot: string): Promise<boolean>;
  /** Resolve filesystem identities; null means non-Git, unsupported means the backend lacks this capability. */
  resolveGitProject?(input: { repoRoot?: string; projectRoot: string }): Promise<{
    repoRoot: string;
    projectRoot: string;
    projectRelativePath: string;
  } | { kind: "unsupported" } | null>;
  addDetachedWorktree(input: {
    repoRoot: string;
    checkoutRoot: string;
    sessionId: string;
    /** Slash-separated project directory within the repository. */
    projectRelativePath?: string;
    /** Branch the worktree starts from; the repository's HEAD when absent. */
    baseRef?: string;
  }): Promise<void>;
};
