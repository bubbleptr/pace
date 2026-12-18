import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createProviderAuthService, type ProviderAuthRuntime } from "./provider-auth";
import { createMcpServersService } from "./mcp-servers";
import { openUrlInBrowser } from "./open-url";
import { createBackendService } from "../service";
import { createInMemorySessionProjectionStore } from "../persistence/session-projection-store";
import { createInMemorySessionEventJournal } from "../persistence/session-event-journal";

const mocks = vi.hoisted(() => ({
  spawn: vi.fn(() => ({ unref: vi.fn() })),
  runMcpCommand: vi.fn(async (_args: string[], _options: { openUrl(url: string): void }) => 0),
}));
vi.mock("node:child_process", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:child_process")>();
  return { ...actual, default: { ...actual, spawn: mocks.spawn }, spawn: mocks.spawn };
});
vi.mock("@pace/pi-mcp/cli.js", () => ({ runMcpCommand: mocks.runMcpCommand }));

const originalPlatform = Object.getOwnPropertyDescriptor(process, "platform")!;
const dirs: string[] = [];
function platform(value: NodeJS.Platform) {
  Object.defineProperty(process, "platform", { ...originalPlatform, value });
}
async function agentDir() {
  const dir = await mkdtemp(join(tmpdir(), "pace-oauth-guard-"));
  dirs.push(dir);
  return dir;
}

const message = /OAuth.*Windows.*security/i;

describe("Windows OAuth security guard", () => {
  beforeEach(() => {
    platform("win32");
    mocks.spawn.mockClear();
    mocks.runMcpCommand.mockClear();
  });
  afterEach(async () => {
    Object.defineProperty(process, "platform", originalPlatform);
    await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
  });

  it("refuses direct URL opening before invoking a shell", () => {
    expect(() => openUrlInBrowser('https://example.test/?a=1&b="%25')).toThrow(message);
    expect(mocks.spawn).not.toHaveBeenCalled();
  });

  it.each([false, true])("refuses provider OAuth before loading Pi with injected opener=%s", async (injected) => {
    const runtime = vi.fn(async (): Promise<ProviderAuthRuntime> => { throw new Error("Pi must not start"); });
    const openExternalUrl = vi.fn();
    const service = createProviderAuthService({
      agentDir: await agentDir(), runtime,
      ...(injected ? { openExternalUrl } : {}),
    });
    await expect(service.loginOAuth("xai")).rejects.toThrow(message);
    expect(runtime).not.toHaveBeenCalled();
    expect(openExternalUrl).not.toHaveBeenCalled();
    expect(mocks.spawn).not.toHaveBeenCalled();
  });

  it.each([false, true])("refuses MCP OAuth before invoking Pi with injected opener=%s", async (injected) => {
    const openExternalUrl = vi.fn();
    const service = createMcpServersService({ agentDir: await agentDir(), ...(injected ? { openExternalUrl } : {}) });
    const result = await service.login("example");
    expect(result).toMatchObject({ ok: false, message: expect.stringMatching(message) });
    expect(mocks.runMcpCommand).not.toHaveBeenCalled();
    expect(openExternalUrl).not.toHaveBeenCalled();
    expect(mocks.spawn).not.toHaveBeenCalled();
  });

  it("returns the guard through backend RPC response envelopes", async () => {
    const dir = await agentDir();
    const runtime = vi.fn(async (): Promise<ProviderAuthRuntime> => { throw new Error("Pi must not start"); });
    const service = createBackendService({
      agentDir: dir,
      dataDir: dir,
      providerAuth: createProviderAuthService({ agentDir: dir, runtime }),
      mcpServers: createMcpServersService({ agentDir: dir }),
      sessionProjectionStore: createInMemorySessionProjectionStore(),
      runtimeJournal: createInMemorySessionEventJournal(),
    });
    try {
      expect(await service.handleRequest({ id: "provider", method: "login_provider_oauth", params: { providerId: "xai" } }))
        .toEqual({ id: "provider", error: expect.stringMatching(message) });
      expect(await service.handleRequest({ id: "mcp", method: "login_mcp_server", params: { name: "example" } }))
        .toEqual({ id: "mcp", result: { ok: false, message: expect.stringMatching(message) } });
      expect(runtime).not.toHaveBeenCalled();
      expect(mocks.runMcpCommand).not.toHaveBeenCalled();
      expect(mocks.spawn).not.toHaveBeenCalled();
    } finally {
      await service.dispose();
    }
  });

  it("keeps Windows API key login available", async () => {
    const login = vi.fn(async (_id, _type, interaction) => {
      expect(await interaction.prompt({ type: "secret", message: "key" })).toBe("my-key");
      return { type: "api_key" as const, key: "my-key" };
    });
    const runtime: ProviderAuthRuntime = {
      getProviderAuthStatus: () => ({ configured: false }),
      getProviders: () => [{ id: "xai", name: "xAI", auth: { apiKey: {}, oauth: {} } }],
      login,
      getAvailableSnapshot: () => [], getModel: () => undefined,
      async completeSimple() { throw new Error("not used"); },
      async logout() {}, async refresh() { return { aborted: false, errors: new Map() }; },
    };
    const service = createProviderAuthService({ agentDir: await agentDir(), runtime: async () => runtime });
    await service.setApiKey("xai", "my-key");
    expect(login).toHaveBeenCalledOnce();
    expect(mocks.spawn).not.toHaveBeenCalled();
  });

  it("preserves injected provider and MCP openers on non-Windows", async () => {
    platform("darwin");
    const url = 'https://example.test/?a=1&b="%25';
    const openExternalUrl = vi.fn();
    const runtime: ProviderAuthRuntime = {
      getProviderAuthStatus: () => ({ configured: false }),
      getProviders: () => [{ id: "xai", name: "xAI", auth: { oauth: {} } }],
      async login(_id, _type, interaction) {
        interaction.notify({ type: "auth_url", url });
        return { type: "oauth", access: "a", refresh: "r", expires: 0 };
      },
      getAvailableSnapshot: () => [], getModel: () => undefined,
      async completeSimple() { throw new Error("not used"); },
      async logout() {}, async refresh() { return { aborted: false, errors: new Map() }; },
    };
    const dir = await agentDir();
    await createProviderAuthService({ agentDir: dir, runtime: async () => runtime, openExternalUrl }).loginOAuth("xai");
    expect(openExternalUrl).toHaveBeenCalledWith(url);
    mocks.runMcpCommand.mockImplementationOnce(async (_args, options) => {
      options.openUrl(url);
      return 0;
    });
    await createMcpServersService({ agentDir: dir, openExternalUrl }).login("example");
    expect(mocks.runMcpCommand).toHaveBeenCalledOnce();
    expect(openExternalUrl).toHaveBeenCalledTimes(2);
    expect(openExternalUrl).toHaveBeenLastCalledWith(url);
    expect(mocks.spawn).not.toHaveBeenCalled();
  });

  it.each([["darwin", "open"], ["linux", "xdg-open"]] as const)(
    "preserves the default %s opener",
    (system, executable) => {
      platform(system);
      const url = 'https://example.test/?a=1&b="%25';
      openUrlInBrowser(url);
      expect(mocks.spawn).toHaveBeenCalledWith(executable, [url], { detached: true, stdio: "ignore" });
    },
  );
});
