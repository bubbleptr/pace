// Provider auth service — list/set/remove API keys and OAuth login/logout
// through Pi ModelRuntime (same auth.json as preflight and runtime). Pi 0.84
// moved auth orchestration from AuthStorage into ModelRuntime; credentials
// persist to auth.json and the runtime snapshot stays in sync.

import { join } from "node:path";
import { ModelRuntime, SettingsManager, readStoredCredential } from "@earendil-works/pi-coding-agent";
import { oauthBrowserUnavailableReason, openUrlInBrowser } from "./open-url";
import { readSettingsPreferredModel } from "./pi-settings";
import {
  PROVIDER_DISPLAY_OVERRIDES,
  describeProviderFailure,
  sortProvidersForDisplay,
  type ProviderAuthId,
  type ProviderAuthMode,
  type ProviderAuthStatusItem,
  type ProviderAuthStatusReport,
  type ProviderConnectionTestResult,
  type ProviderFailureKind,
} from "@pace/core";

type RuntimeInstance = Awaited<ReturnType<typeof ModelRuntime.create>>;
type AuthInteraction = Parameters<RuntimeInstance["login"]>[2];
type AuthPrompt = Parameters<AuthInteraction["prompt"]>[0];
type AuthEvent = Parameters<AuthInteraction["notify"]>[0];
type StoredCredential = ReturnType<typeof readStoredCredential>;
type ProbeModel = Parameters<RuntimeInstance["completeSimple"]>[0];
type RuntimeProvider = {
  id: string;
  name: string;
  auth: { apiKey?: unknown; oauth?: unknown };
};

/** Minimal runtime surface so tests can substitute a stub. */
export type ProviderAuthRuntime = Pick<
  RuntimeInstance,
  | "getProviderAuthStatus"
  | "login"
  | "logout"
  | "refresh"
  | "getAvailableSnapshot"
  | "getModel"
  | "completeSimple"
> & {
  getProviders(): readonly RuntimeProvider[];
};

export type ProviderAuthService = {
  listStatus(): Promise<ProviderAuthStatusReport>;
  setApiKey(providerId: ProviderAuthId, apiKey: string): Promise<ProviderAuthStatusReport>;
  remove(providerId: ProviderAuthId): Promise<ProviderAuthStatusReport>;
  loginOAuth(providerId: ProviderAuthId): Promise<ProviderAuthStatusReport>;
  logout(providerId: ProviderAuthId): Promise<ProviderAuthStatusReport>;
  testConnection(
    providerId: ProviderAuthId,
    modelId?: string,
  ): Promise<ProviderConnectionTestResult>;
};

export type ProviderAuthServiceOptions = {
  agentDir: string;
  openExternalUrl?: (url: string) => void | Promise<void>;
  /** The backend's shared Pace ModelRuntime (ADR-0043), resolved lazily. */
  runtime: () => Promise<ProviderAuthRuntime>;
  /** Probe deadline. Production uses 15s; tests shorten it. */
  connectionTestTimeoutMs?: number;
};

function maskKey(key: string): string {
  const trimmed = key.trim();
  if (trimmed.length <= 4) {
    return "••••";
  }

  return `…${trimmed.slice(-4)}`;
}

function modeFromCredential(credential: StoredCredential): ProviderAuthMode {
  if (!credential) {
    return "none";
  }

  if (credential.type === "api_key") {
    return "api_key";
  }

  if (credential.type === "oauth") {
    return "oauth";
  }

  return "none";
}

function keyHintFromCredential(credential: StoredCredential): string | undefined {
  if (!credential) {
    return undefined;
  }

  if (credential.type === "api_key" && typeof credential.key === "string") {
    return maskKey(credential.key);
  }

  if (credential.type === "oauth") {
    const access = typeof credential.access === "string" ? credential.access : "";
    if (access) {
      return maskKey(access);
    }
  }

  return undefined;
}

function findRuntimeProvider(runtime: ProviderAuthRuntime, providerId: string) {
  const provider = runtime.getProviders().find((entry) => entry.id === providerId);
  if (!provider) {
    throw new Error(`Unknown provider "${providerId}".`);
  }

  return provider;
}

/** A prompt that never settles: browser/device-code flows race a manual-code
 * prompt against the callback server. Pace has no paste box, so we pend and
 * let the browser callback (or device-code poll) win. */
function pendPrompt(): Promise<string> {
  return new Promise<string>(() => {});
}

const CONNECTION_TEST_TIMEOUT_MS = 15_000;
const MAX_PROBE_MODELS = 3;

function timeoutMessage(timeoutMs: number): string {
  return `Timed out after ${timeoutMs / 1000} seconds`;
}

/** Probe order. An explicit model is the only candidate; otherwise a few
 * snapshot models, because the first one listed can be a model this account
 * cannot use (Codex lists gpt-5.3-codex-spark, which ChatGPT plans reject).
 * The Pi settings default goes first: the user already runs it, so it is the
 * model most likely to work. */
async function probeCandidates(
  runtime: ProviderAuthRuntime,
  agentDir: string,
  providerId: string,
  modelId?: string,
) {
  const snapshot = runtime.getAvailableSnapshot();
  if (modelId) {
    const listed = snapshot.find((model) => model.provider === providerId && model.id === modelId);
    if (listed) return [listed];
    const resolved = runtime.getModel(providerId, modelId);
    return resolved?.provider === providerId ? [resolved] : [];
  }

  const models = snapshot.filter((model) => model.provider === providerId);
  const preferred = await readSettingsPreferredModel(agentDir);
  const preferredIndex =
    preferred?.provider === providerId
      ? models.findIndex((model) => model.id === preferred.modelId)
      : -1;
  if (preferredIndex > 0) {
    models.unshift(...models.splice(preferredIndex, 1));
  }
  return models.slice(0, MAX_PROBE_MODELS);
}

async function probeModel(
  runtime: ProviderAuthRuntime,
  model: ProbeModel,
  signal: AbortSignal,
  timeoutMs: number,
): Promise<ProviderConnectionTestResult> {
  const started = Date.now();
  try {
    // This runtime is not a session. Leaving sessionId unset keeps the
    // probe off provider session caches and out of Pace's session journal,
    // which only records gateway events.
    const response = await settleOrAbort(
      runtime.completeSimple(
        model,
        { messages: [{ role: "user", content: "ping", timestamp: started }] },
        { maxTokens: 1, signal, maxRetries: 0 },
      ),
      signal,
    );

    if (response.stopReason === "aborted" || signal.aborted) {
      return failureResult("network", timeoutMessage(timeoutMs), "", model.id);
    }

    if (response.stopReason === "error") {
      const failure = describeProviderFailure(response.errorMessage ?? "Connection test failed");
      return failureResult(failure.kind, failure.message, failure.detail, model.id);
    }

    return {
      ok: true,
      modelId: model.id,
      latencyMs: Math.max(0, Date.now() - started),
    };
  } catch (error) {
    if (signal.aborted) {
      return failureResult("network", timeoutMessage(timeoutMs), "", model.id);
    }

    const failure = describeProviderFailure(error);
    return failureResult(failure.kind, failure.message, failure.detail, model.id);
  }
}

function failureResult(
  kind: ProviderFailureKind,
  message: string,
  detail: string,
  modelId?: string,
): ProviderConnectionTestResult {
  return {
    ok: false,
    kind,
    message,
    detail,
    ...(modelId ? { modelId } : {}),
  };
}

/**
 * Resolves when `work` settles, or rejects when `signal` aborts — whichever
 * comes first. completeSimple is supposed to honor the signal, but a provider
 * that ignores it must not leave Settings waiting.
 */
function settleOrAbort<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) {
    return Promise.reject(signal.reason);
  }

  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });
    work.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      },
    );
  });
}

/**
 * Stable ID of this installation. OpenAI registers a ChatGPT subscription login
 * against it and rejects the login without one. Pi keeps it in the global
 * settings file, so reading it through the same settings manager registers the
 * Pi TUI and Pace as one installation rather than two.
 *
 * The ID is saved before the login starts, not when the flow asks for it: Pi's
 * setters only queue their write, and the Pi TUI reads that file from another
 * process. A save that fails would hand OpenAI an ID no later process knows.
 */
async function resolveDeviceId(agentDir: string): Promise<string> {
  const settings = SettingsManager.create(agentDir, agentDir, { projectTrusted: false });
  const deviceId = settings.getOrCreateDeviceId();
  await settings.flush();
  const [failure] = settings.drainErrors();

  if (failure) {
    throw new Error(
      `Could not save this installation's ID to ${failure.path ?? failure.scope}: ${failure.error.message}`,
    );
  }

  return deviceId;
}

export function createProviderAuthService(
  options: ProviderAuthServiceOptions,
): ProviderAuthService {
  const authPath = join(options.agentDir, "auth.json");
  const openExternal = options.openExternalUrl ?? openUrlInBrowser;
  const getRuntime = options.runtime;

  const listStatus = async (): Promise<ProviderAuthStatusReport> => {
    const runtime = await getRuntime();
    // Re-read auth.json so logins done in the Pi TUI while Pace is open show up.
    await runtime.refresh({ allowNetwork: false }).catch(() => {});

    const providers = sortProvidersForDisplay(
      runtime.getProviders().map((provider) => {
        const credential = readStoredCredential(provider.id, authPath);
        const mode = modeFromCredential(credential);
        const status = runtime.getProviderAuthStatus(provider.id);
        const keyHint = keyHintFromCredential(credential);

        return {
          id: provider.id,
          label: PROVIDER_DISPLAY_OVERRIDES[provider.id] ?? provider.name,
          supportsApiKey: Boolean(provider.auth.apiKey),
          supportsOAuth: Boolean(provider.auth.oauth),
          mode,
          configured: status.configured || mode !== "none",
          ...(keyHint ? { keyHint } : {}),
          ...(status.label ? { statusLabel: status.label } : {}),
        };
      }),
    );

    return {
      agentDir: options.agentDir,
      authPath,
      providers,
      configuredCount: providers.filter((provider) => provider.configured).length,
    };
  };

  return {
    listStatus,

    async setApiKey(providerId, apiKey) {
      const runtime = await getRuntime();
      const provider = findRuntimeProvider(runtime, providerId);

      if (!provider.auth.apiKey) {
        throw new Error(`Provider "${providerId}" does not support API keys.`);
      }

      const trimmed = apiKey.trim();
      if (!trimmed) {
        throw new Error("API key must not be empty.");
      }
      // API-key "login" is a stored-credential write: the provider's apiKey
      // login prompt returns the key, which ModelRuntime persists to auth.json.
      await runtime.login(providerId, "api_key", {
        prompt: (prompt: AuthPrompt) =>
          prompt.type === "secret" ? Promise.resolve(trimmed) : pendPrompt(),
        notify: () => {},
      });
      return listStatus();
    },

    async remove(providerId) {
      const runtime = await getRuntime();
      findRuntimeProvider(runtime, providerId);
      await runtime.logout(providerId);
      return listStatus();
    },

    async loginOAuth(providerId) {
      // A callback's safety cannot be established from its function type, so
      // fail closed even for injected openers until a safe bridge is available.
      const unavailable = oauthBrowserUnavailableReason();
      if (unavailable) throw new Error(unavailable);
      const runtime = await getRuntime();
      const provider = findRuntimeProvider(runtime, providerId);

      if (!provider.auth.oauth) {
        throw new Error(`Provider "${providerId}" does not support subscription login.`);
      }
      const deviceId = await resolveDeviceId(options.agentDir);
      await runtime.login(
        providerId,
        "oauth",
        {
          prompt: (prompt: AuthPrompt) => {
            // Codex asks browser vs device-code; GUI always takes the browser flow.
            if (prompt.type === "select") {
              const browser = prompt.options.find((option) => option.id === "browser");
              if (browser) {
                return Promise.resolve(browser.id);
              }
            }

            return pendPrompt();
          },
          notify: (event: AuthEvent) => {
            if (event.type === "auth_url") {
              void openExternal(event.url);
            } else if (event.type === "device_code") {
              void openExternal(event.verificationUri);
            }
          },
        },
        { getDeviceId: () => deviceId },
      );

      return listStatus();
    },

    async logout(providerId) {
      const runtime = await getRuntime();
      findRuntimeProvider(runtime, providerId);
      await runtime.logout(providerId);
      return listStatus();
    },

    async testConnection(providerId, modelId) {
      const runtime = await getRuntime();
      findRuntimeProvider(runtime, providerId);
      // Local snapshot only. The probe below is the network request.
      await runtime.refresh({ allowNetwork: false }).catch(() => {});

      const candidates = await probeCandidates(runtime, options.agentDir, providerId, modelId);
      if (candidates.length === 0) {
        return failureResult(
          "unknown",
          modelId
            ? `Model "${modelId}" is not available for this provider`
            : "No model is available to test for this provider",
          "",
          modelId,
        );
      }

      const timeoutMs = options.connectionTestTimeoutMs ?? CONNECTION_TEST_TIMEOUT_MS;
      const controller = new AbortController();
      const timer = setTimeout(() => {
        controller.abort(new DOMException(timeoutMessage(timeoutMs), "TimeoutError"));
      }, timeoutMs);

      try {
        let result: ProviderConnectionTestResult | undefined;
        for (const model of candidates) {
          result = await probeModel(runtime, model, controller.signal, timeoutMs);
          // Auth, plan and network failures hold for every model of the
          // provider; only an unclassified failure may be model-specific.
          if (result.ok || result.kind !== "unknown" || controller.signal.aborted) {
            return result;
          }
        }
        return result!;
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
