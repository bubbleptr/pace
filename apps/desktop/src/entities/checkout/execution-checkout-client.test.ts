import { describe, expect, it } from "vitest";
import { createInvokeExecutionCheckoutGitClient } from "@/entities/checkout/execution-checkout-client";
import { createExecutionCheckoutManager } from "@/entities/checkout/execution-checkout";

describe("Invoke Execution Checkout Git client", () => {
  it("keeps browser-only sessions local when the backend is unavailable", async () => {
    const client = createInvokeExecutionCheckoutGitClient();
    await expect(client.resolveGitProject?.({ projectRoot: "/browser-project" })).resolves.toBeNull();
  });

  it.each([
    'Unknown backend RPC method "resolve_git_project".',
    "Git project resolution is not available",
  ])("rejects managed checkout but allows foreground on unsupported capability: %s", async (message) => {
    const commands: string[] = [];
    const invoke = async <T,>(command: string): Promise<T> => {
      commands.push(command);
      if (command === "resolve_git_project") throw new Error(message);
      throw new Error(`Unexpected command: ${command}`);
    };
    const manager = createExecutionCheckoutManager({ gitClient: createInvokeExecutionCheckoutGitClient({ invoke }) });
    const project = { id: "legacy", projectRoot: "C:/repo" };
    await expect(manager.prepareCheckout({
      sessionId: "legacy", strategy: "background-managed", baseRef: "main", project,
    })).rejects.toThrow(/upgrade.*backend/i);
    const checkout = await manager.prepareCheckout({ sessionId: "legacy", strategy: "foreground-local", project });
    expect(checkout).toMatchObject({ mode: "foreground-local", runtimeCwd: "C:/repo", projectRelativePath: "." });
    expect(commands).toEqual(["resolve_git_project", "resolve_git_project"]);
  });

  it("continues to allow a confirmed non-Git directory for background sessions", async () => {
    const client = createInvokeExecutionCheckoutGitClient({ invoke: async <T,>() => null as T });
    const checkout = await createExecutionCheckoutManager({ gitClient: client }).prepareCheckout({
      sessionId: "nongit", strategy: "background-managed", project: { id: "nongit", projectRoot: "C:/folder" },
    });
    expect(checkout).toMatchObject({ mode: "foreground-local", runtimeCwd: "C:/folder" });
  });

  it("does not treat a security error containing an unsupported message as capability absence", async () => {
    const message = 'Project root must be inside repo root: Unknown backend RPC method "resolve_git_project".';
    const client = createInvokeExecutionCheckoutGitClient({ invoke: async () => { throw new Error(message); } });
    await expect(client.resolveGitProject?.({ projectRoot: "/outside" })).rejects.toThrow(message);
    const manager = createExecutionCheckoutManager({ gitClient: client });
    for (const strategy of ["foreground-local", "background-managed"] as const) {
      await expect(manager.prepareCheckout({
        sessionId: "outside", strategy, project: { id: "outside", projectRoot: "/outside" },
      })).rejects.toThrow(message);
    }
  });

  it("forwards trusted Git project resolution and propagates validation errors", async () => {
    const invoke = async <T,>(command: string, args?: Record<string, unknown>) => {
      expect(command).toBe("resolve_git_project");
      expect(args).toEqual({ repoRoot: "C:/Repo", projectRoot: "C:/Repo/app" });
      return { repoRoot: "C:/Repo", projectRoot: "C:/Repo/app", projectRelativePath: "app" } as T;
    };
    const client = createInvokeExecutionCheckoutGitClient({ invoke });
    await expect(client.resolveGitProject?.({ repoRoot: "C:/Repo", projectRoot: "C:/Repo/app" }))
      .resolves.toEqual({ repoRoot: "C:/Repo", projectRoot: "C:/Repo/app", projectRelativePath: "app" });
    const failing = createInvokeExecutionCheckoutGitClient({ invoke: async () => { throw new Error("outside"); } });
    await expect(failing.resolveGitProject?.({ projectRoot: "C:/other" })).rejects.toThrow("outside");
  });

  it("propagates legacy Git repository check failures", async () => {
    const client = createInvokeExecutionCheckoutGitClient({ invoke: async () => { throw new Error("permission denied"); } });
    await expect(client.isGitRepository("/repo")).rejects.toThrow("permission denied");
  });

  it("delegates Git repository checks and detached worktree creation through invoke", async () => {
    const invocations: Array<{ command: string; args?: Record<string, unknown> }> = [];
    const invoke = async <T,>(command: string, args?: Record<string, unknown>) => {
      invocations.push({ command, args });

      if (command === "is_git_repository") {
        return true as T;
      }

      return undefined as T;
    };
    const client = createInvokeExecutionCheckoutGitClient({ invoke });

    await expect(client.isGitRepository("/Users/void/code/opensource/Pig")).resolves.toBe(true);
    await expect(
      client.addDetachedWorktree({
        repoRoot: "/Users/void/code/opensource/Pig",
        checkoutRoot: "/Users/void/code/opensource/.pig-worktrees/Pig/session-1",
        sessionId: "session-1",
      }),
    ).resolves.toBeUndefined();
    expect(invocations).toEqual([
      {
        command: "is_git_repository",
        args: {
          repoRoot: "/Users/void/code/opensource/Pig",
        },
      },
      {
        command: "add_detached_worktree",
        args: {
          input: {
            repoRoot: "/Users/void/code/opensource/Pig",
            checkoutRoot: "/Users/void/code/opensource/.pig-worktrees/Pig/session-1",
            sessionId: "session-1",
          },
        },
      },
    ]);
  });
});
