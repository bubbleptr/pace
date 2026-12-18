import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider, createMemoryHistory, createRootRoute, createRoute, createRouter } from "@tanstack/react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SettingsDialog } from "@/pages/settings";
import { McpSettingsSection } from "@/pages/settings-mcp";
import type { PaceRendererApi } from "@/shared/runtime";
import { createBackendService, type BackendService } from "../service";
import { createInMemorySessionProjectionStore } from "../persistence/session-projection-store";
import { createInMemorySessionEventJournal } from "../persistence/session-event-journal";
import { createProviderAuthService, type ProviderAuthRuntime } from "./provider-auth";
import { createMcpServersService } from "./mcp-servers";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const mocks = vi.hoisted(() => ({
  spawn: vi.fn(() => ({ unref: vi.fn() })),
  runMcpCommand: vi.fn(async () => 0),
}));
vi.mock("node:child_process", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:child_process")>();
  return { ...actual, default: { ...actual, spawn: mocks.spawn }, spawn: mocks.spawn };
});
vi.mock("@pace/pi-mcp/cli.js", () => ({ runMcpCommand: mocks.runMcpCommand }));

const originalPlatform = Object.getOwnPropertyDescriptor(process, "platform")!;
let service: BackendService;
let dir: string;
const runtime = vi.fn(async (): Promise<ProviderAuthRuntime> => { throw new Error("Pi must not start"); });
const expectedError = "OAuth browser sign-in is temporarily unavailable on Windows for security reasons.";

describe("Windows OAuth errors in settings", () => {
  beforeEach(async () => {
    Object.defineProperty(process, "platform", { ...originalPlatform, value: "win32" });
    mocks.spawn.mockClear();
    mocks.runMcpCommand.mockClear();
    runtime.mockClear();
    dir = await mkdtemp(join(tmpdir(), "pace-oauth-ui-"));
    service = createBackendService({
      agentDir: dir, dataDir: dir,
      providerAuth: createProviderAuthService({ agentDir: dir, runtime }),
      mcpServers: createMcpServersService({ agentDir: dir }),
      sessionProjectionStore: createInMemorySessionProjectionStore(),
      runtimeJournal: createInMemorySessionEventJournal(),
    });
    const invoke = vi.fn(async (command: string, args?: Record<string, unknown>) => {
      if (command === "login_provider_oauth" || command === "login_mcp_server") {
        // Simulate the main-process RPC response-to-rejection bridge; Electron is not running.
        const response = await service.handleRequest({ id: "1", method: command, params: args });
        if (response.error) throw new Error(response.error);
        return response.result;
      }
      if (command === "list_provider_auth_status") return {
        agentDir: dir, authPath: "auth.json", configuredCount: 0,
        providers: [{ id: "xai", label: "Grok (xAI)", supportsApiKey: true, supportsOAuth: true, mode: "none", configured: false }],
      };
      if (command === "list_available_model_controls") return { models: [], selected: null };
      if (command === "get_mcp_config") return {
        configPath: "mcp.json", errors: [], servers: [{ name: "example", source: "mcp.json", enabled: true, exposure: "codemode", kind: "http", transport: "https://example.test/mcp", usesOAuth: true, hasStoredCredentials: false }],
      };
      if (command === "probe_mcp_servers") return { errors: [], servers: [{ name: "example", state: "needs-auth", tools: [] }] };
      if (command === "update:status") return { state: "disabled", currentVersion: "0.0.1", reason: "disabled" };
      return undefined;
    });
    window.pace = {
      invoke: invoke as PaceRendererApi["invoke"],
      onBackendEvent: vi.fn(() => vi.fn()), onBrowserEvent: vi.fn(() => vi.fn()),
      onUpdateEvent: vi.fn(() => vi.fn()), onWindowFocusChanged: vi.fn(() => vi.fn()),
      onNavigateRequest: vi.fn(() => vi.fn()),
    };
  });
  afterEach(async () => {
    await service.dispose();
    Object.defineProperty(process, "platform", originalPlatform);
    await rm(dir, { recursive: true, force: true });
    delete window.pace;
  });

  it("shows a provider guard error instead of waiting for a browser", async () => {
    const root = createRootRoute({ component: () => <SettingsDialog /> });
    const route = createRoute({ getParentRoute: () => root, path: "/usage", component: () => null });
    const router = createRouter({ history: createMemoryHistory({ initialEntries: ["/usage?settings=providers"] }), routeTree: root.addChildren([route]) });
    render(<QueryClientProvider client={new QueryClient()}><RouterProvider router={router} /></QueryClientProvider>);
    const card = await screen.findByTestId("provider-subscription-xai");
    await userEvent.setup().click(within(card).getByRole("button", { name: "Login with subscription" }));
    expect(await within(card).findByRole("alert")).toHaveTextContent(expectedError);
    expect(runtime).not.toHaveBeenCalled();
    expect(mocks.spawn).not.toHaveBeenCalled();
  });

  it("shows an MCP guard error instead of waiting for a browser", async () => {
    render(<QueryClientProvider client={new QueryClient()}><McpSettingsSection enabled /></QueryClientProvider>);
    const row = await screen.findByTestId("mcp-server-example");
    await userEvent.setup().click(await within(row).findByRole("button", { name: "Sign in" }));
    expect(await within(row).findByRole("alert")).toHaveTextContent(expectedError);
    expect(mocks.runMcpCommand).not.toHaveBeenCalled();
    expect(mocks.spawn).not.toHaveBeenCalled();
  });
});
