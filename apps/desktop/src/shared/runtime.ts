import { browserSessionSummaries } from "@/fixtures/browser-session-summaries";
import type { BackendRpcEvent } from "@pace/backend";
import type { BrowserEvent } from "@/shared/browser-protocol";
import type { NavigateRequest } from "@/shared/navigate-protocol";
import type { UpdateStatus } from "@/shared/update-protocol";
import type {
  McpConfigReport,
  McpExposure,
  McpProbeReport,
  McpServerConfigItem,
  McpServerState,
  SessionDetail,
} from "@pace/core";
import type { SessionSummary } from "@/entities/session/sessions";

declare global {
  interface Window {
    pace?: PaceRendererApi;
  }
}

export type PaceRendererApi = {
  /** Synchronous host platform, available before the document is initialized. */
  readonly platform?: string;
  invoke<T>(command: string, args?: Record<string, unknown>): Promise<T>;
  onBackendEvent(listener: (event: BackendRpcEvent) => void): () => void;
  /** Embedded browser view events; main-process only, never the backend. */
  onBrowserEvent(listener: (event: BrowserEvent) => void): () => void;
  onUpdateEvent(listener: (event: UpdateStatus) => void): () => void;
  onWindowFocusChanged(listener: () => void): () => void;
  onNavigateRequest(listener: (request: NavigateRequest) => void): () => void;
};

type InvokeArgs = Record<string, unknown>;

const emptyConfigInventory = {
  packages: [],
  extensions: [],
  skills: [],
  promptTemplates: [],
  themes: [],
};

// Browser-dev custom providers: a mutable in-memory stand-in for models.json
// so the Settings CRUD UI is usable without a desktop backend.
type BrowserCustomProvider = {
  id: string;
  name: string;
  baseUrl: string;
  apiFormat: string;
  keyHint?: string;
  models: Array<{ id: string; name?: string; contextWindow?: number }>;
  source: string;
};
let browserCustomProviders: BrowserCustomProvider[] = [];

function browserCustomProvidersReport() {
  return {
    configPath: "/browser-dev/models.json",
    providers: browserCustomProviders,
    errors: [] as string[],
  };
}

function upsertBrowserCustomProvider(input: Record<string, unknown>) {
  const id = String(input.id ?? "");
  const apiKey = String(input.apiKey ?? "");
  const hint = apiKey ? `…${apiKey.slice(-4)}` : undefined;
  const models = Array.isArray(input.models)
    ? input.models.flatMap((entry) => {
        if (!entry || typeof entry !== "object") return [];
        const model = entry as Record<string, unknown>;
        return typeof model.id === "string" ? [{ id: model.id }] : [];
      })
    : [];
  const previousId = typeof input.previousId === "string" ? input.previousId : undefined;
  if (previousId && previousId !== id) {
    browserCustomProviders = browserCustomProviders.filter((entry) => entry.id !== previousId);
  }
  const entry: BrowserCustomProvider = {
    id,
    name: String(input.name ?? id),
    baseUrl: String(input.baseUrl ?? ""),
    apiFormat: String(input.apiFormat ?? "openai-completions"),
    keyHint: hint,
    models,
    source: "/browser-dev/models.json",
  };
  const index = browserCustomProviders.findIndex((item) => item.id === id);
  if (index >= 0) browserCustomProviders[index] = entry;
  else browserCustomProviders.push(entry);
}
const browserSessionSummaryFixture: SessionSummary[] = browserSessionSummaries;

// Browser-dev MCP fixture. One mutable list backs both reads, so Settings
// mutations (enable, exposure, sign-in, add, remove) stay consistent between
// the config report and the probe report for the life of the page.
type BrowserMcpServer = McpServerConfigItem & {
  /** Probable state once enabled; `enabled: false` always reports "disabled". */
  state: McpServerState;
  tools: string[];
  error?: string;
};

const browserMcpConfigPath = "/browser-dev/mcp.json";

const browserMcpServers: BrowserMcpServer[] = [
  {
    name: "filesystem",
    source: browserMcpConfigPath,
    enabled: true,
    exposure: "codemode",
    kind: "stdio",
    transport: "npx -y @modelcontextprotocol/server-filesystem ~/Documents",
    usesOAuth: false,
    hasStoredCredentials: false,
    state: "connected",
    tools: ["read_file", "write_file", "list_directory", "search_files"],
  },
  {
    name: "sentry",
    source: browserMcpConfigPath,
    enabled: true,
    exposure: "codemode",
    kind: "http",
    transport: "https://mcp.sentry.dev/mcp",
    usesOAuth: true,
    hasStoredCredentials: false,
    state: "needs-auth",
    tools: [],
  },
  {
    name: "linear",
    source: browserMcpConfigPath,
    enabled: true,
    exposure: "codemode",
    kind: "http",
    transport: "https://mcp.linear.app/mcp",
    usesOAuth: true,
    // Signed-in OAuth server: connected and able to sign out.
    hasStoredCredentials: true,
    state: "connected",
    tools: ["search_issues", "get_issue", "list_projects"],
  },
  {
    name: "internal-api",
    source: browserMcpConfigPath,
    enabled: true,
    exposure: "deferred",
    kind: "http",
    transport: "http://localhost:8321/mcp",
    usesOAuth: true,
    // OAuth-shaped by config but never signed in: connected, no Sign out.
    hasStoredCredentials: false,
    state: "connected",
    tools: ["get_status"],
  },
  {
    name: "legacy-db",
    source: browserMcpConfigPath,
    enabled: true,
    exposure: "direct",
    kind: "stdio",
    transport: "node scripts/db-mcp-server.js",
    usesOAuth: false,
    hasStoredCredentials: false,
    state: "failed",
    tools: [],
    error: 'MCP server "legacy-db" failed to connect: spawn node ENOENT',
  },
  {
    name: "playwright",
    source: browserMcpConfigPath,
    enabled: false,
    exposure: "deferred",
    kind: "stdio",
    transport: "npx -y @playwright/mcp@latest",
    usesOAuth: false,
    hasStoredCredentials: false,
    state: "connected",
    tools: ["browser_navigate", "browser_click", "browser_snapshot"],
  },
];

function browserMcpConfig(): McpConfigReport {
  return {
    configPath: browserMcpConfigPath,
    errors: [],
    servers: browserMcpServers.map(
      ({ state: _state, tools: _tools, error: _error, ...item }) => item,
    ),
  };
}

function browserMcpProbe(): McpProbeReport {
  return {
    errors: [],
    servers: browserMcpServers.map((server) => ({
      name: server.name,
      state: server.enabled ? server.state : "disabled",
      tools: server.enabled ? server.tools : [],
      ...(server.enabled && server.error ? { error: server.error } : {}),
    })),
  };
}

function browserMcpServer(name: unknown): BrowserMcpServer | undefined {
  return browserMcpServers.find((server) => server.name === name);
}

export function isElectronRuntime() {
  return typeof window !== "undefined" && window.pace !== undefined;
}

function browserSessionDetail(summary: SessionSummary): SessionDetail {
  return {
    id: summary.id,
    timestamp: summary.timestamp,
    project: summary.project,
    totalCostUsd: summary.totalCostUsd,
    totalTokens: summary.totalTokens,
    primaryModel: summary.primaryModel,
    turnCount: 3,
    durationSeconds: 420,
    turns: [
      {
        kind: "message",
        role: "user",
        timestamp: summary.timestamp,
        parts: [
          {
            partType: "text",
            text: `Inspect ${summary.project} trajectory usage and layout behavior.`,
            payload: {},
          },
        ],
      },
      {
        kind: "message",
        role: "assistant",
        timestamp: summary.timestamp,
        model: summary.primaryModel,
        usage: {
          inputTokens: Math.round(summary.totalTokens * 0.42),
          outputTokens: Math.round(summary.totalTokens * 0.38),
          cacheReadTokens: Math.round(summary.totalTokens * 0.16),
          cacheWriteTokens: Math.max(0, summary.totalTokens - Math.round(summary.totalTokens * 0.96)),
          totalTokens: summary.totalTokens,
        },
        cost: {
          inputUsd: summary.totalCostUsd * 0.34,
          outputUsd: summary.totalCostUsd * 0.5,
          cacheReadUsd: summary.totalCostUsd * 0.1,
          cacheWriteUsd: summary.totalCostUsd * 0.06,
          totalUsd: summary.totalCostUsd,
        },
        parts: [
          {
            partType: "thinking",
            text: [
              "Read the current workspace state.",
              "Compare the rendered layout with the target fixed-pane behavior.",
              "Keep trajectory output scoped to the detail panel.",
            ].join("\n"),
            payload: {},
          },
          {
            partType: "toolCall",
            name: "read_file",
            payload: {
              input: {
                path: "src/trace.tsx",
              },
            },
          },
          {
            partType: "toolResult",
            name: "read_file",
            text: "Trajectory workspace uses a fixed split layout with independent scroll panes.",
            payload: {},
          },
        ],
      },
      {
        kind: "annotation",
        title: "Browser development fixture",
        timestamp: summary.timestamp,
        parts: [
          {
            partType: "text",
            text: "This trajectory detail is generated from browser-session-summaries.json for web-only debugging outside Electron.",
            payload: {},
          },
        ],
      },
    ],
  };
}

export function invokeBrowserFallback<T>(command: string, args?: InvokeArgs): Promise<T> {
  switch (command) {
    case "update:status":
    case "update:check":
    case "update:install":
      return Promise.resolve({
        state: "disabled",
        currentVersion: "development",
        reason: "Updates are only available in the packaged desktop app.",
      } as T);
    case "select_project_directory": {
      if (typeof window === "undefined") {
        return Promise.resolve(null as T);
      }

      const selectedPath = window.prompt("Project path");

      return Promise.resolve((selectedPath?.trim() || null) as T);
    }
    case "reveal_project_in_finder":
      return Promise.resolve(undefined as T);
    case "check_project_directories": {
      // No filesystem in the browser: never flag a project as missing.
      const roots = Array.isArray(args?.roots) ? (args.roots as string[]) : [];
      return Promise.resolve(Object.fromEntries(roots.map((root) => [root, true])) as T);
    }
    case "get_chat_workspace_root":
      return Promise.resolve({ path: "/tmp/pigui-chats" } as T);
    case "get_runtime_info":
      return Promise.resolve({
        appVersion: "development",
        piVersion: "development",
        mode: "SDK",
        platform: "browser",
        arch: "unknown",
        electronVersion: null,
        isDevDataDir: true,
      } as T);
    case "list_session_projections":
      return Promise.resolve([] as T);
    case "list_sessions":
      return Promise.resolve(browserSessionSummaryFixture as T);
    case "get_session_detail": {
      const id = typeof args?.id === "string" ? args.id : "";
      const summary = browserSessionSummaryFixture.find((session) => session.id === id);
      if (!summary) {
        return Promise.reject(new Error(`Browser session fixture "${id}" was not found.`));
      }
      return Promise.resolve(browserSessionDetail(summary) as T);
    }
    case "select_local_resource":
      return Promise.resolve(null as T);
    case "add_local_resource":
      return Promise.reject(new Error("Local resources require the desktop app"));
    case "remove_local_resource":
    case "install_package":
    case "update_package":
    case "set_resource_enabled":
      return Promise.resolve({ progress: [] } as T);
    case "remove_package":
      return Promise.resolve({ removed: true, progress: [] } as T);
    case "search_package_catalog":
      return Promise.reject(new Error("The package catalogue requires the desktop app"));
    case "check_package_updates":
      return Promise.resolve({ updates: [], progress: [] } as T);
    case "get_config_inventory":
      return Promise.resolve(emptyConfigInventory as T);
    case "run_environment_preflight":
      return Promise.resolve({
        checkedAt: new Date().toISOString(),
        checks: [
          {
            id: "pi_runtime",
            severity: "required",
            status: "pass",
            title: "Pi Runtime",
            summary: "Browser development fixture",
          },
          {
            id: "data_directory",
            severity: "required",
            status: "pass",
            title: "Data directory",
            summary: "Browser development fixture",
          },
          {
            id: "model_auth",
            severity: "required",
            status: "pass",
            title: "Model auth",
            summary: "Browser development fixture",
          },
          {
            id: "git",
            severity: "optional",
            status: "skip",
            title: "Git",
            summary: "Browser development fixture",
          },
        ],
        requiredPassed: true,
        optionalFailed: false,
        canContinue: true,
      } as T);
    case "get_environment_preflight_status":
      return Promise.resolve({ completedAt: "2026-07-25T00:00:00.000Z" } as T);
    case "complete_environment_preflight":
      return Promise.resolve({ completedAt: new Date().toISOString() } as T);
    case "list_provider_auth_status":
      return Promise.resolve({
        agentDir: "/browser-dev",
        authPath: "/browser-dev/auth.json",
        configuredCount: 1,
        providers: [
          {
            id: "openai",
            label: "OpenAI",
            supportsApiKey: true,
            // Pi 0.99 moved ChatGPT subscription OAuth onto `openai`.
            supportsOAuth: true,
            mode: "api_key",
            configured: true,
            keyHint: "…dev1",
          },
          {
            id: "openai-codex",
            label: "ChatGPT / Codex",
            supportsApiKey: false,
            supportsOAuth: true,
            mode: "none",
            configured: false,
          },
          {
            id: "anthropic",
            label: "Anthropic",
            supportsApiKey: true,
            supportsOAuth: true,
            mode: "none",
            configured: false,
          },
          {
            id: "radius",
            label: "Radius",
            supportsApiKey: true,
            supportsOAuth: true,
            mode: "none",
            configured: false,
          },
          {
            id: "github-copilot",
            label: "GitHub Copilot",
            supportsApiKey: true,
            supportsOAuth: true,
            mode: "none",
            configured: false,
          },
          {
            id: "kimi-coding",
            label: "Kimi For Coding",
            supportsApiKey: true,
            supportsOAuth: true,
            mode: "none",
            configured: false,
          },
          {
            id: "openrouter",
            label: "OpenRouter",
            supportsApiKey: true,
            supportsOAuth: true,
            mode: "none",
            configured: false,
          },
          {
            id: "deepseek",
            label: "DeepSeek",
            supportsApiKey: true,
            supportsOAuth: false,
            mode: "none",
            configured: false,
          },
          {
            id: "xai",
            label: "Grok (xAI)",
            supportsApiKey: true,
            supportsOAuth: true,
            mode: "none",
            configured: false,
          },
        ],
      } as T);
    case "set_provider_api_key":
    case "remove_provider_auth":
    case "login_provider_oauth":
    case "logout_provider_auth":
      return invokeBrowserFallback("list_provider_auth_status");
    case "test_provider_connection":
      return Promise.resolve({
        ok: false,
        kind: "unknown",
        message: "Connection tests run in the desktop app",
        detail: "",
      } as T);
    case "list_custom_providers":
      return Promise.resolve(browserCustomProvidersReport() as T);
    case "upsert_custom_provider": {
      const input = args?.input as Record<string, unknown> | undefined;
      if (input && typeof input.id === "string") {
        upsertBrowserCustomProvider(input);
      }
      return Promise.resolve(browserCustomProvidersReport() as T);
    }
    case "remove_custom_provider":
      if (typeof args?.providerId === "string") {
        browserCustomProviders = browserCustomProviders.filter(
          (entry) => entry.id !== args?.providerId,
        );
      }
      return Promise.resolve(browserCustomProvidersReport() as T);
    case "get_mcp_config":
      return Promise.resolve(browserMcpConfig() as T);
    case "probe_mcp_servers":
      return Promise.resolve(browserMcpProbe() as T);
    case "set_mcp_server_enabled": {
      const server = browserMcpServer(args?.name);
      if (server) server.enabled = args?.enabled === true;
      return Promise.resolve(browserMcpConfig() as T);
    }
    case "set_mcp_server_exposure": {
      const server = browserMcpServer(args?.name);
      if (server && typeof args?.exposure === "string") {
        server.exposure = args.exposure as McpExposure;
      }
      return Promise.resolve(browserMcpConfig() as T);
    }
    case "login_mcp_server": {
      const server = browserMcpServer(args?.name);
      if (!server) {
        return Promise.resolve({
          ok: false,
          message: `No MCP server named "${args?.name}".`,
        } as T);
      }
      server.state = "connected";
      server.hasStoredCredentials = true;
      if (server.tools.length === 0) {
        server.tools = ["search_issues", "get_issue", "list_projects"];
      }
      return Promise.resolve({
        ok: true,
        message: `Signed in to MCP server "${server.name}".`,
      } as T);
    }
    case "logout_mcp_server": {
      const server = browserMcpServer(args?.name);
      if (!server?.usesOAuth) {
        return Promise.resolve({
          ok: false,
          message: `MCP server "${args?.name}" does not use OAuth.`,
        } as T);
      }
      // Pi's logout reports "No stored credentials" when nothing was stored.
      if (!server.hasStoredCredentials) {
        return Promise.resolve({
          ok: false,
          message: `No stored credentials for MCP server "${server.name}".`,
        } as T);
      }
      server.hasStoredCredentials = false;
      server.state = "needs-auth";
      server.tools = [];
      return Promise.resolve({
        ok: true,
        message: `Signed out of MCP server "${server.name}".`,
      } as T);
    }
    case "add_mcp_server": {
      const input = (args?.input ?? {}) as {
        kind?: string;
        name?: string;
        command?: string;
        url?: string;
        args?: string[];
        exposure?: McpExposure;
      };
      const name = input.name?.trim();
      const command = input.command?.trim() ?? "";
      const transport =
        input.kind === "http"
          ? (input.url?.trim() ?? "")
          : [command, ...(input.args ?? [])].join(" ").trim();
      if (!name || !transport || (input.kind !== "http" && !command)) {
        return Promise.resolve({
          ok: false,
          message: "Invalid MCP server input.",
        } as T);
      }
      browserMcpServers.push({
        name,
        source: browserMcpConfigPath,
        enabled: true,
        exposure: input.exposure ?? "codemode",
        kind: input.kind === "http" ? "http" : "stdio",
        transport,
        // No headers can be entered in this form, so HTTP adds are OAuth-able.
        usesOAuth: input.kind === "http",
        hasStoredCredentials: false,
        state: "connected",
        tools: [],
      });
      return Promise.resolve({
        ok: true,
        message: `Added global MCP server "${name}".`,
      } as T);
    }
    case "remove_mcp_server": {
      const index = browserMcpServers.findIndex(
        (server) => server.name === args?.name,
      );
      if (index < 0) {
        return Promise.resolve({
          ok: false,
          message: `No global MCP server named "${args?.name}".`,
        } as T);
      }
      browserMcpServers.splice(index, 1);
      return Promise.resolve({
        ok: true,
        message: `Removed global MCP server "${args?.name}".`,
      } as T);
    }
    case "resolve_tool_schemas":
      return Promise.resolve({ schemas: {} } as T);
    case "list_prompt_commands":
      return Promise.resolve({ source: "static", commands: [] } as T);
    case "search_workspace_files":
      return Promise.resolve({ matches: [], truncated: false } as T);
    case "resolve_session_files":
      // No filesystem in the browser: nothing is confirmed, so no inline
      // code span renders as a file reference.
      return Promise.resolve({ files: [] } as T);
    case "send_subagent":
    case "stop_subagent":
      return Promise.reject(new Error("Subagent control requires the desktop app"));
    case "get_project_git_summary":
      // Outside Electron there is no Git to ask; the draft's Location row
      // simply shows no branch.
      return Promise.resolve({
        projectRoot: typeof args?.projectRoot === "string" ? args.projectRoot : "",
        branch: null,
        branches: [],
      } as T);
    case "refresh_model_catalog":
      // Browser dev has no Pi model store to fetch. Report a completed refresh
      // so Settings → Models can render the button and timestamp.
      return Promise.resolve({
        refreshedAt: new Date().toISOString(),
        errors: {},
      } as T);
    case "list_available_model_controls":
      return Promise.resolve({
        models: [
          {
            provider: "openai",
            modelId: "gpt-4.1",
            name: "GPT-4.1",
            thinkingLevels: ["off"],
          },
        ],
        selected: {
          provider: "openai",
          modelId: "gpt-4.1",
          thinkingLevel: "off",
        },
      } as T);
    default:
      return Promise.reject(
        new Error(`Backend command "${command}" is unavailable outside Electron.`),
      );
  }
}

/**
 * Electron re-throws whatever an `ipcMain.handle` handler raised, wrapped in
 * its own channel prefix. Surfaces read these messages out to the user, so the
 * wrapper is stripped once here rather than in every error state.
 */
const electronInvokeWrapper = /^Error invoking remote method '[^']*': (?:Error: )?/;

function unwrapInvokeError(error: unknown) {
  if (!(error instanceof Error) || !electronInvokeWrapper.test(error.message)) {
    return error;
  }

  return new Error(error.message.replace(electronInvokeWrapper, ""));
}

export function invoke<T>(command: string, args?: InvokeArgs) {
  if (isElectronRuntime()) {
    return window.pace!.invoke<T>(command, args).catch((error: unknown) => {
      throw unwrapInvokeError(error);
    });
  }

  return invokeBrowserFallback<T>(command, args);
}

export function selectProjectDirectory() {
  return invoke<string | null>("select_project_directory");
}

/** Maps each root to whether it is an existing directory, as stat'ed by the backend. */
export function checkProjectDirectories(roots: string[]) {
  return invoke<Record<string, boolean>>("check_project_directories", { roots });
}

export function revealProjectInFinder(
  path: string,
  options?: { ensure?: boolean },
) {
  return invoke<void>(
    "reveal_project_in_finder",
    options?.ensure ? { path, ensure: true } : { path },
  );
}

export async function onWindowFocusChanged(refetch: () => unknown) {
  if (isElectronRuntime()) {
    return window.pace!.onWindowFocusChanged(() => {
      void refetch();
    });
  }

  if (typeof window === "undefined") {
    return () => {};
  }

  const handleFocus = () => {
    void refetch();
  };

  window.addEventListener("focus", handleFocus);
  return () => {
    window.removeEventListener("focus", handleFocus);
  };
}

export function onBackendEvent(listener: (event: BackendRpcEvent) => void) {
  if (!isElectronRuntime()) {
    return () => {};
  }

  return window.pace!.onBackendEvent(listener);
}

export function onBrowserEvent(listener: (event: BrowserEvent) => void) {
  if (!isElectronRuntime()) {
    return () => {};
  }

  return window.pace!.onBrowserEvent(listener);
}

export function onUpdateEvent(listener: (event: UpdateStatus) => void) {
  if (!isElectronRuntime()) {
    return () => {};
  }

  return window.pace!.onUpdateEvent(listener);
}

export function onNavigateRequest(listener: (request: NavigateRequest) => void) {
  if (!isElectronRuntime()) {
    return () => {};
  }

  return window.pace!.onNavigateRequest(listener);
}
