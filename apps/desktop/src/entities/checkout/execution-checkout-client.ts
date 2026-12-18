import type { ExecutionCheckoutGitClient } from "@/entities/checkout/execution-checkout";
import { invoke as invokeRuntime, isElectronRuntime } from "@/shared/runtime";

type InvokeCommand = <T>(
  command: string,
  args?: Record<string, unknown>,
) => Promise<T>;

export type InvokeExecutionCheckoutGitClientOptions = {
  invoke?: InvokeCommand;
};

export function createInvokeExecutionCheckoutGitClient(
  options: InvokeExecutionCheckoutGitClientOptions = {},
): ExecutionCheckoutGitClient {
  const invoke = options.invoke ?? invokeRuntime;

  return {
    async resolveGitProject(input) {
      if (!options.invoke && !isElectronRuntime()) return null;
      try {
        return await invoke("resolve_git_project", input);
      } catch (error) {
        // Distinguish missing capability from a confirmed non-Git project.
        if (error instanceof Error && (
          error.message === 'Unknown backend RPC method "resolve_git_project".' ||
          error.message === "Git project resolution is not available"
        )) return { kind: "unsupported" as const };
        throw error;
      }
    },

    async isGitRepository(repoRoot) {
      if (!options.invoke && !isElectronRuntime()) return false;
      return invoke<boolean>("is_git_repository", { repoRoot });
    },

    async addDetachedWorktree(input) {
      await invoke<void>("add_detached_worktree", { input });
    },
  };
}
