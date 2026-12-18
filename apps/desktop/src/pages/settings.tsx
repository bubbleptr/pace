import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { RadioList, RadioListItem } from "@astryxdesign/core/RadioList";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { Collapsible } from "@astryxdesign/core/Collapsible";
import { MoreMenu } from "@astryxdesign/core/MoreMenu";
import {
  CheckboxList,
  CheckboxListItem,
} from "@astryxdesign/core/CheckboxList";
import { Tab, TabList } from "@astryxdesign/core/TabList";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Token } from "@astryxdesign/core/Token";
import { useCallback, useEffect, type ReactNode, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { Layout, LayoutContent, LayoutPanel } from "@astryxdesign/core/Layout";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { SideNav, SideNavItem } from "@astryxdesign/core/SideNav";
import { Heading, Text } from "@astryxdesign/core/Text";
import { useMediaQuery } from "@astryxdesign/core/hooks";
import {
  useSettingsDialog,
  type SettingsSection,
} from "@/shared/settings-navigation";
import {
  AnimatedFile,
  AnimatedInformationCircle,
  AnimatedKey,
  AnimatedMessage,
  AnimatedPuzzle,
  AnimatedRobot,
  AnimatedSettings,
  MoreHorizontal,
  RefreshCw,
} from "@/shared/ui/icons";
import { ChangelogSection } from "@/pages/settings-changelog";
import { McpSettingsSection } from "@/pages/settings-mcp";
import { CustomProvidersSection } from "@/pages/settings-custom-providers";
import paceIcon from "../../../../build/icon-512.png";
import { ProviderIcon } from "@/entities/provider/provider-icon";
import { useModelCatalog } from "@/entities/model/use-model-catalog";
import { formatTimestamp } from "@/entities/session/sessions";
import { providerAuthStatusQueryKey } from "@/entities/session/use-provider-auth-status";
import {
  getVisibleModels,
  saveVisibleModels,
} from "@/entities/model/visible-models";
import { useUpdateStatus } from "@/entities/update/use-update-status";
import { isModelVisible } from "@/entities/model/model-selector/model-selector-logic";
import { invoke, revealProjectInFinder } from "@/shared/runtime";
import { languageOptions, translate, useTranslation } from "@/shared/i18n";
import {
  colorModeOptions,
  resolveColorMode,
  themeOption,
  themeOptions,
  useAppearance,
  type ColorMode,
  type ThemeId,
} from "@/shared/theme";
import type { UpdateStatus } from "@/shared/update-protocol";
import {
  showsSubscriptionCard,
  type ProviderAuthId,
  type ProviderAuthStatusItem,
  type ProviderAuthStatusReport,
  type ProviderConnectionTestResult,
  type ProviderFailureKind,
  type RuntimeModelCapability,
} from "@pace/core";

type AuthTab = "subscription" | "api_key";

async function listProviderAuthStatus() {
  return invoke<ProviderAuthStatusReport>("list_provider_auth_status");
}

function statusSummary(provider: ProviderAuthStatusItem) {
  if (!provider.configured || provider.mode === "none") {
    return translate("Not configured");
  }

  if (provider.mode === "oauth") {
    return provider.statusLabel
      ? translate("Subscription · {label}", { label: provider.statusLabel })
      : translate("Subscription connected");
  }

  if (provider.mode === "api_key") {
    return provider.keyHint
      ? translate("API key · {hint}", { hint: provider.keyHint })
      : translate("API key configured");
  }

  return translate("Configured");
}

function connectionEpochKey(providerId: string) {
  return ["provider-connection-epoch", providerId] as const;
}

function bumpProviderConnectionEpoch(queryClient: QueryClient, providerId: string) {
  queryClient.setQueryData<number>(connectionEpochKey(providerId), (current) => (current ?? 0) + 1);
}

type ConnectionTone = "success" | "warning" | "danger";

type ConnectionStatus = {
  tone?: ConnectionTone;
  label: string;
  /** Model and latency: useful when debugging, noise on the card. */
  title?: string;
  /** Raw provider text, shown only behind Details. */
  detail?: string;
  needsSignIn?: boolean;
};

const FAILURE_STATUS: Record<
  ProviderFailureKind,
  (mode: ProviderAuthStatusItem["mode"]) => Pick<ConnectionStatus, "tone" | "label" | "needsSignIn">
> = {
  auth: (mode) =>
    mode === "oauth"
      ? { tone: "warning", label: translate("Sign-in expired"), needsSignIn: true }
      : { tone: "warning", label: translate("API key rejected") },
  entitlement: () => ({ tone: "warning", label: translate("Not covered by your plan") }),
  network: () => ({ tone: "danger", label: translate("Can't reach provider") }),
  unknown: () => ({ tone: "danger", label: translate("Check failed") }),
};

function connectionStatus(
  provider: ProviderAuthStatusItem,
  check: ProviderConnectionCheck,
): ConnectionStatus {
  // While a check runs the button carries the progress; the line keeps what
  // is currently known instead of repeating "Checking…".
  if (check.transportError) {
    return { tone: "danger", label: translate("Check failed"), detail: check.transportError };
  }
  const result = check.result;
  // Never checked: the credential summary is the whole story.
  if (!result) return { label: statusSummary(provider) };
  if (result.ok) {
    return {
      tone: "success",
      label: translate("Working"),
      title: `${result.modelId} · ${result.latencyMs} ms`,
    };
  }
  return {
    ...FAILURE_STATUS[result.kind](provider.mode),
    title: [result.message, result.modelId].filter(Boolean).join(" · "),
    detail: result.detail || undefined,
  };
}

type ProviderConnectionCheck = {
  result?: ProviderConnectionTestResult;
  checking: boolean;
  transportError?: string;
  run: () => void;
};

function useProviderConnectionCheck(providerId: string): ProviderConnectionCheck {
  const epochQuery = useQuery({
    queryKey: connectionEpochKey(providerId),
    queryFn: () => 0,
    initialData: 0,
    // Epoch only moves when a credential write bumps it. Do not refetch it back to 0.
    enabled: false,
    staleTime: Infinity,
  });
  const epoch = epochQuery.data ?? 0;
  const query = useQuery({
    queryKey: ["provider-connection-test", providerId, epoch],
    queryFn: () =>
      invoke<ProviderConnectionTestResult>("test_provider_connection", {
        providerId,
      }),
    // The result is an explicit probe, not something Settings should fetch on open.
    enabled: false,
    retry: false,
    staleTime: Infinity,
  });
  const { refetch } = query;
  const run = useCallback(() => {
    void refetch();
  }, [refetch]);

  return {
    result: query.data,
    checking: query.isFetching,
    transportError:
      !query.isFetching && query.isError
        ? query.error instanceof Error
          ? query.error.message
          : translate("Connection test failed")
        : undefined,
    run,
  };
}

function ProviderStatusLine({ status }: { status: ConnectionStatus }) {
  return (
    <HStack gap={1.5} vAlign="center" data-testid="provider-connection-status">
      {status.tone ? (
        <span
          aria-hidden="true"
          style={{
            inlineSize: 6,
            blockSize: 6,
            borderRadius: "var(--radius-full)",
            background: `var(--${status.tone})`,
            flexShrink: 0,
          }}
        />
      ) : null}
      <span title={status.title}>
        <Text as="p" type="supporting">
          {status.label}
        </Text>
      </span>
    </HStack>
  );
}

function ProviderStatusDetails({ detail }: { detail?: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  if (!detail) return null;
  return (
    <Collapsible
      trigger={<Text type="body" size="sm" color="secondary">{t("Details")}</Text>}
      isOpen={open}
      onOpenChange={setOpen}
    >
      {open ? (
        <Text as="div" type="body" size="sm" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
          {detail}
        </Text>
      ) : null}
    </Collapsible>
  );
}

function ProviderCheckButton({ check }: { check: ProviderConnectionCheck }) {
  const { t } = useTranslation();

  return (
    <Button
      variant="ghost"
      size="sm"
      label={check.checking ? t("Checking…") : t("Check")}
      icon={<RefreshCw aria-hidden="true" />}
      isDisabled={check.checking}
      onClick={check.run}
    />
  );
}

function ProviderCardHeader({
  provider,
  status,
  actions,
}: {
  provider: ProviderAuthStatusItem;
  status: ConnectionStatus;
  actions?: ReactNode;
}) {
  return (
    <HStack gap={3} vAlign="start">
      <ProviderIcon providerId={provider.id} label={provider.label} />
      <VStack gap={1} style={{ flex: 1, minInlineSize: 0 }}>
        <Heading level={3}>{provider.label}</Heading>
        <ProviderStatusLine status={status} />
      </VStack>
      {actions ? (
        <HStack gap={1} vAlign="center">
          {actions}
        </HStack>
      ) : null}
    </HStack>
  );
}

function ProviderApiKeyCard({
  provider,
  onSaved,
}: {
  provider: ProviderAuthStatusItem;
  onSaved: () => void;
}) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const [apiKey, setApiKey] = useState("");
  const [error, setError] = useState<string | null>(null);
  const saveMutation = useMutation({
    mutationFn: () =>
      invoke<ProviderAuthStatusReport>("set_provider_api_key", {
        providerId: provider.id,
        apiKey,
      }),
    onSuccess: () => {
      bumpProviderConnectionEpoch(queryClient, provider.id);
      setApiKey("");
      setError(null);
      onSaved();
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : String(err));
    },
  });
  const removeMutation = useMutation({
    mutationFn: () =>
      invoke<ProviderAuthStatusReport>("remove_provider_auth", {
        providerId: provider.id,
      }),
    onSuccess: () => {
      bumpProviderConnectionEpoch(queryClient, provider.id);
      setError(null);
      onSaved();
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : String(err));
    },
  });

  const check = useProviderConnectionCheck(provider.id);
  const status = connectionStatus(provider, check);

  return (
    <Card data-testid={`provider-api-key-${provider.id}`}>
      <ProviderCardHeader
        provider={provider}
        status={status}
        actions={
          provider.configured ? (
            <>
              <ProviderCheckButton check={check} />
              <MoreMenu
                icon={<MoreHorizontal aria-hidden="true" />}
                label={t("{label} actions", { label: provider.label })}
                size="sm"
                variant="ghost"
                isDisabled={removeMutation.isPending}
                items={[
                  {
                    label: t("Remove key…"),
                    onClick: () => {
                      if (
                        window.confirm(
                          t(
                            "Remove credentials for {label}? This cannot be undone from the UI.",
                            { label: provider.label },
                          ),
                        )
                      ) {
                        removeMutation.mutate();
                      }
                    },
                  },
                ]}
              />
            </>
          ) : null
        }
      />
      <VStack gap={3} style={{ marginBlockStart: "var(--spacing-4)" }}>
        <ProviderStatusDetails detail={status.detail} />
        <TextInput
          label={t("{label} API key", { label: provider.label })}
          isLabelHidden
          placeholder={t("Paste API key")}
          type="password"
          value={apiKey}
          onChange={(value) => setApiKey(value)}
        />
        <HStack gap={2} wrap="wrap" vAlign="center">
          <Button
            variant="primary"
            label={
              provider.configured && provider.mode === "api_key"
                ? t("Replace key")
                : t("Save key")
            }
            isDisabled={!apiKey.trim() || saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
          />
        </HStack>
        {error ? (
          <Text
            as="p"
            type="supporting"
            role="alert"
            style={{ color: "var(--danger)" }}
          >
            {error}
          </Text>
        ) : null}
      </VStack>
    </Card>
  );
}

function ProviderSubscriptionCard({
  provider,
  onSaved,
}: {
  provider: ProviderAuthStatusItem;
  onSaved: () => void;
}) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  const loginMutation = useMutation({
    mutationFn: () =>
      invoke<ProviderAuthStatusReport>("login_provider_oauth", {
        providerId: provider.id,
      }),
    onSuccess: () => {
      bumpProviderConnectionEpoch(queryClient, provider.id);
      setError(null);
      onSaved();
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : String(err));
    },
  });
  const logoutMutation = useMutation({
    mutationFn: () =>
      invoke<ProviderAuthStatusReport>("logout_provider_auth", {
        providerId: provider.id,
      }),
    onSuccess: () => {
      bumpProviderConnectionEpoch(queryClient, provider.id);
      setError(null);
      onSaved();
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : String(err));
    },
  });

  const check = useProviderConnectionCheck(provider.id);
  const status = connectionStatus(provider, check);
  const signedIn = provider.mode === "oauth";
  const showLogin = !signedIn || status.needsSignIn;
  const loginLabel = loginMutation.isPending
    ? t("Waiting for browser…")
    : signedIn
      ? t("Sign in again")
      : t("Login with subscription");

  return (
    <Card data-testid={`provider-subscription-${provider.id}`}>
      <ProviderCardHeader
        provider={provider}
        status={status}
        actions={
          <>
            {provider.configured ? <ProviderCheckButton check={check} /> : null}
            {signedIn ? (
              <MoreMenu
                icon={<MoreHorizontal aria-hidden="true" />}
                label={t("{label} actions", { label: provider.label })}
                size="sm"
                variant="ghost"
                isDisabled={logoutMutation.isPending}
                items={[
                  {
                    label: t("Log out…"),
                    onClick: () => {
                      if (
                        window.confirm(
                          t("Log out of {label} subscription?", { label: provider.label }),
                        )
                      ) {
                        logoutMutation.mutate();
                      }
                    },
                  },
                ]}
              />
            ) : null}
          </>
        }
      />
      {showLogin || status.detail || error ? (
        <VStack gap={3} style={{ marginBlockStart: "var(--spacing-4)" }}>
          {showLogin ? (
            <HStack gap={2} wrap="wrap" vAlign="center">
              <Button
                variant="primary"
                label={loginLabel}
                isDisabled={loginMutation.isPending}
                onClick={() => loginMutation.mutate()}
              />
            </HStack>
          ) : null}
          <ProviderStatusDetails detail={status.detail} />
          {error ? (
            <Text
              as="p"
              type="supporting"
              role="alert"
              style={{ color: "var(--danger)" }}
            >
              {error}
            </Text>
          ) : null}
        </VStack>
      ) : null}
    </Card>
  );
}

function groupModelsByProvider(models: RuntimeModelCapability[]) {
  const groups = new Map<string, RuntimeModelCapability[]>();

  for (const model of models) {
    const group = groups.get(model.provider);

    if (group) {
      group.push(model);
    } else {
      groups.set(model.provider, [model]);
    }
  }

  return Array.from(groups, ([provider, providerModels]) => ({
    provider,
    models: providerModels,
  }));
}

/**
 * Which catalog models the composer selector may offer (issue #102). Stored
 * per install, read by the selector; nothing stored means "not configured"
 * and lists everything, while an empty set hides every model.
 */
function ModelVisibilitySection({
  active,
  providerLabels,
}: {
  /** Entering the Models page asks for a network refresh. */
  active: boolean;
  providerLabels: Record<string, string>;
}) {
  const { t } = useTranslation();
  const modelCatalog = useModelCatalog();
  const [refreshError, setRefreshError] = useState<string>();
  const { refresh: refreshCatalog } = modelCatalog;
  const runRefresh = useCallback(
    (force: boolean) => {
      refreshCatalog({ force }).then(
        () => setRefreshError(undefined),
        (error: unknown) => {
          setRefreshError(
            error instanceof Error ? error.message : t("Could not refresh models."),
          );
        },
      );
    },
    [refreshCatalog],
  );
  useEffect(() => {
    if (active) runRefresh(false);
  }, [active, runRefresh]);
  const models = modelCatalog.catalog?.models ?? [];
  const isLoading = modelCatalog.status === "loading";
  const isRefreshing = modelCatalog.refreshing;
  const lastRefresh = modelCatalog.lastRefresh;
  const catalogOffline = lastRefresh !== null && "offline" in lastRefresh;
  const refreshedAt = lastRefresh && "refreshedAt" in lastRefresh ? lastRefresh.refreshedAt : undefined;
  const catalogErrors = lastRefresh && "errors" in lastRefresh ? lastRefresh.errors : {};
  const errorMessage = modelCatalog.status !== "error"
    ? undefined
    : modelCatalog.error instanceof Error
      ? modelCatalog.error.message
      : t("Could not load the model catalog.");
  const [visibleModels, setVisibleModels] = useState(getVisibleModels);

  // The checkboxes show what the selector will actually list, so they run
  // through the same predicate — including its "unconfigured means all" rule.
  // Persisting from this set also drops entries the catalog no longer has.
  const checkedModels = models.filter((model) =>
    isModelVisible(model, visibleModels),
  );

  const replaceProviderSelection = (provider: string, modelIds: string[]) => {
    const next = [
      ...checkedModels
        .filter((model) => model.provider !== provider)
        .map(({ provider: keptProvider, modelId }) => ({
          provider: keptProvider,
          modelId,
        })),
      ...modelIds.map((modelId) => ({ provider, modelId })),
    ];

    setVisibleModels(next);
    saveVisibleModels(next);
  };

  return (
    <VStack
      as="section"
      aria-labelledby="settings-models-heading"
      gap={3}
      id="models"
    >
      <VStack gap={2}>
        <Heading level={2} id="settings-models-heading">
          {t("Models")}
        </Heading>
        <Text as="p" type="supporting">
          {t("Choose which models the composer model selector offers.")}
        </Text>
        <HStack gap={3} vAlign="center" wrap="wrap">
          <Button
            variant="secondary"
            label={t("Refresh models")}
            isDisabled={catalogOffline || isRefreshing}
            onClick={() => runRefresh(true)}
          />
          {refreshedAt ? (
            <Text as="p" type="supporting">
              {t("Last refreshed ·")}{" "}
              <time dateTime={refreshedAt}>{formatTimestamp(refreshedAt)}</time>
            </Text>
          ) : null}
        </HStack>
        {catalogOffline ? (
          <Text as="p" type="supporting">
            {t("Refresh is unavailable while PI_OFFLINE is set.")}
          </Text>
        ) : null}
        {refreshError ? (
          <Text
            as="p"
            type="supporting"
            role="alert"
            style={{ color: "var(--danger)" }}
          >
            {refreshError}
          </Text>
        ) : null}
        {Object.entries(catalogErrors).map(([providerId, message]) => (
          <Text
            as="p"
            key={providerId}
            type="supporting"
            role="alert"
            style={{ color: "var(--danger)" }}
          >
            {providerLabels[providerId] ?? providerId}: {message}
          </Text>
        ))}
      </VStack>

      {isLoading ? (
        <Text as="p" type="supporting">
          {t("Loading…")}
        </Text>
      ) : null}
      {errorMessage ? (
        <Text
          as="p"
          type="supporting"
          role="alert"
          style={{ color: "var(--danger)" }}
        >
          {errorMessage}
        </Text>
      ) : null}
      {!isLoading && !errorMessage && models.length === 0 ? (
        <Text as="p" type="supporting">
          {t("No models are available yet. Configure a provider in Providers first.")}
        </Text>
      ) : null}

      {groupModelsByProvider(models).map((group) => {
        const label = providerLabels[group.provider] ?? group.provider;
        const checkedIds = group.models
          .filter((model) => isModelVisible(model, visibleModels))
          .map((model) => model.modelId);

        return (
          <Card
            data-testid={`model-visibility-${group.provider}`}
            key={group.provider}
          >
            <HStack gap={3} vAlign="center">
              <ProviderIcon providerId={group.provider} label={label} />
              <Heading level={3}>{label}</Heading>
              <CheckboxInput
                label={t("Select all")}
                size="sm"
                style={{ marginInlineStart: "auto" }}
                value={
                  checkedIds.length === group.models.length
                    ? true
                    : checkedIds.length === 0
                      ? false
                      : "indeterminate"
                }
                onChange={(checked) =>
                  replaceProviderSelection(
                    group.provider,
                    checked ? group.models.map((model) => model.modelId) : [],
                  )
                }
              />
            </HStack>
            <VStack style={{ marginBlockStart: "var(--spacing-4)" }}>
              <CheckboxList
                hasDividers
                isLabelHidden
                label={t("{label} models", { label })}
                width="100%"
              >
                {group.models.map((model) => (
                  <CheckboxListItem
                    description={model.modelId}
                    isChecked={checkedIds.includes(model.modelId)}
                    key={model.modelId}
                    label={model.name}
                    // The checkbox conveys visibility; a row fill implies navigation selection.
                    style={{ backgroundColor: "transparent" }}
                    onCheck={(checked) =>
                      replaceProviderSelection(
                        group.provider,
                        checked
                          ? [...checkedIds, model.modelId]
                          : checkedIds.filter((modelId) => modelId !== model.modelId),
                      )
                    }
                  />
                ))}
              </CheckboxList>
            </VStack>
          </Card>
        );
      })}
    </VStack>
  );
}

function updateStatusText(status: UpdateStatus) {
  switch (status.state) {
    case "disabled":
      return status.reason ?? translate("Updates are unavailable in this build.");
    case "idle":
      return translate("You're up to date.");
    case "checking":
      return translate("Checking for updates…");
    case "available":
      return status.availableVersion
        ? translate("Version {version} is available.", {
            version: status.availableVersion,
          })
        : translate("An update is available.");
    case "downloading":
      return typeof status.progressPercent === "number"
        ? translate("Downloading update… {percent}%", {
            percent: Math.round(status.progressPercent),
          })
        : translate("Downloading update…");
    case "ready":
      return status.availableVersion
        ? translate("Version {version} is ready to install.", {
            version: status.availableVersion,
          })
        : translate("An update is ready to install.");
    case "error":
      return status.message ?? translate("Could not check for updates.");
  }
}

type RuntimeInfo = {
  appVersion: string;
  piVersion: string;
  mode: "SDK";
  platform: string;
  arch: string;
  electronVersion: string | null;
  isDevDataDir: boolean;
};

// Plain text, one field per line, so it pastes cleanly into a GitHub issue.
function formatDiagnostics(info: RuntimeInfo): string {
  return [
    `Pace ${info.appVersion}`,
    `Pi SDK ${info.piVersion}`,
    `Mode ${info.mode}`,
    `Platform ${info.platform} ${info.arch}`,
    `Electron ${info.electronVersion ?? "unknown"}`,
    `Dev data dir ${info.isDevDataDir ? "yes" : "no"}`,
  ].join("\n");
}

function AboutUpdatesSection() {
  const { t } = useTranslation();
  const status = useUpdateStatus();
  const runtimeQuery = useQuery({
    queryKey: ["runtime-info"],
    queryFn: () => invoke<RuntimeInfo>("get_runtime_info"),
  });
  const [diagnosticsCopied, setDiagnosticsCopied] = useState(false);
  const copyDiagnostics = async () => {
    if (!runtimeQuery.data) return;
    await navigator.clipboard.writeText(formatDiagnostics(runtimeQuery.data));
    setDiagnosticsCopied(true);
    window.setTimeout(() => setDiagnosticsCopied(false), 1500);
  };
  const checkMutation = useMutation({
    mutationFn: () => invoke("update:check"),
  });
  const installMutation = useMutation({
    mutationFn: () => invoke("update:install"),
  });

  return (
    <VStack
      as="section"
      aria-labelledby="settings-about-heading"
      gap={3}
      data-testid="settings-about"
    >
      <VStack gap={2}>
        <Heading level={2} id="settings-about-heading">
          {t("About & Updates")}
        </Heading>
        <HStack gap={3} vAlign="center">
          <img src={paceIcon} alt="" className="size-20 shrink-0" />
          <VStack gap={1}>
            <Heading level={3}>{t("Pace Agent")}</Heading>
            <Text as="p" type="supporting">
              {status
                ? t("Version {version}", { version: status.currentVersion })
                : t("Loading version…")}
            </Text>
            {runtimeQuery.data?.piVersion ? (
              <Text as="p" type="supporting">
                Pi SDK {runtimeQuery.data.piVersion}
              </Text>
            ) : null}
          </VStack>
        </HStack>
        {status ? (
          <Text
            as="p"
            type="supporting"
            style={
              status.state === "error" ? { color: "var(--danger)" } : undefined
            }
          >
            {updateStatusText(status)}
          </Text>
        ) : null}
      </VStack>
      <Card>
        <HStack gap={2} wrap="wrap">
          <Button
            variant="primary"
            label={t("Check for updates")}
            isDisabled={
              !status ||
              status.state === "disabled" ||
              status.state === "checking" ||
              checkMutation.isPending
            }
            onClick={() => checkMutation.mutate()}
          />
          {status?.state === "ready" ? (
            <Button
              variant="primary"
              label={t("Restart to update")}
              isDisabled={installMutation.isPending}
              onClick={() => installMutation.mutate()}
            />
          ) : null}
          <Button
            variant="secondary"
            label={diagnosticsCopied ? t("Copied") : t("Copy diagnostics")}
            isDisabled={!runtimeQuery.data}
            onClick={() => {
              void copyDiagnostics();
            }}
          />
        </HStack>
      </Card>
    </VStack>
  );
}

function ChatsSettingsSection({ enabled }: { enabled: boolean }) {
  const { t } = useTranslation();
  const rootQuery = useQuery({
    queryKey: ["chat-workspace-root"],
    queryFn: () => invoke<{ path: string }>("get_chat_workspace_root"),
    enabled,
  });
  const path = rootQuery.data?.path ?? "";

  return (
    <VStack
      as="section"
      aria-labelledby="settings-chats-heading"
      gap={3}
      data-testid="settings-chats"
    >
      <VStack gap={2}>
        <Heading level={2} id="settings-chats-heading">
          {t("Chats")}
        </Heading>
        <Text as="p" type="supporting">
          {t("Each Chat Session works in its own folder under this directory.")}
        </Text>
      </VStack>
      <Card>
        <VStack gap={3}>
          <Text as="p" type="supporting">
            {rootQuery.isPending
              ? t("Loading…")
              : path || t("Chat workspace path unavailable.")}
          </Text>
          <Button
            variant="secondary"
            label={t("Open folder")}
            isDisabled={!path}
            onClick={() => {
              void revealProjectInFinder(path, { ensure: true });
            }}
          />
        </VStack>
      </Card>
    </VStack>
  );
}

/**
 * Color theme + light/dark mode. The picker is a small radio group of swatch
 * cards so a palette can be judged before it is applied; <Theme> picks up the
 * saved preference from the same store without a restart.
 */
function AppearanceSettingsSection() {
  const { t } = useTranslation();
  const { theme, mode, effectiveMode, setTheme, setMode } = useAppearance();
  const groupRef = useRef<HTMLDivElement>(null);
  const forcedMode = themeOption(theme).forcedMode;

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"].includes(event.key)) {
      return;
    }
    event.preventDefault();
    const buttons = Array.from(
      groupRef.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]') ?? [],
    );
    if (buttons.length === 0) return;
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : -1;
    const next = buttons[(current + step + buttons.length) % buttons.length];
    next.focus();
    setTheme(next.dataset.themeId as ThemeId);
  };

  return (
    <VStack
      as="section"
      aria-labelledby="settings-appearance-heading"
      gap={3}
      data-testid="settings-appearance"
    >
      <VStack gap={2}>
        <Heading level={3} id="settings-appearance-heading">
          {t("Appearance")}
        </Heading>
        <Text as="p" type="supporting">
          {t("Choose the colors Pace uses for its interface.")}
        </Text>
      </VStack>
      <div
        ref={groupRef}
        role="radiogroup"
        aria-label={t("Theme")}
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))",
          gap: "var(--spacing-3)",
        }}
        onKeyDown={onKeyDown}
      >
        {themeOptions.map((option) => (
          <button
            className="pigui-theme-option"
            type="button"
            role="radio"
            aria-checked={theme === option.id}
            data-testid={`theme-option-${option.id}`}
            data-theme-id={option.id}
            key={option.id}
            onClick={() => setTheme(option.id)}
          >
            <span className="pigui-theme-swatches" aria-hidden="true">
              {option.swatches.map((color) => (
                <span
                  className="pigui-theme-swatch"
                  key={color}
                  style={{ backgroundColor: color }}
                />
              ))}
            </span>
            <Text type="body" size="sm" weight="semibold">
              {option.label}
            </Text>
            <Text type="supporting" size="sm" color="secondary">
              {t(option.description)}
            </Text>
          </button>
        ))}
      </div>
      {forcedMode ? (
        <Text as="p" type="supporting">
          {t("This theme always uses dark colors.")}
        </Text>
      ) : (
        <Card>
          <RadioList
            label={t("Color mode")}
            value={effectiveMode}
            onChange={(value) => {
              if (value === "system" || value === "light" || value === "dark") {
                setMode(value as ColorMode);
              }
            }}
          >
            {colorModeOptions.map((option) => (
              <RadioListItem
                key={option.value}
                value={option.value}
                label={t(option.label)}
                description={t(option.description)}
              />
            ))}
          </RadioList>
        </Card>
      )}
      <Text as="p" type="supporting">
        {t("The theme applies immediately and is remembered on this device.")}
      </Text>
    </VStack>
  );
}

function GeneralSettingsSection() {
  const { t, language, setLanguage } = useTranslation();

  return (
    <VStack
      as="section"
      aria-labelledby="settings-general-heading"
      gap={5}
      data-testid="settings-general"
    >
      <VStack gap={3}>
        <VStack gap={2}>
          <Heading level={2} id="settings-general-heading">
            {t("General")}
          </Heading>
          <Text as="p" type="supporting">
            {t("Choose the language Pace uses for its interface.")}
          </Text>
        </VStack>
        <Card>
          <RadioList
            label={t("Language")}
            value={language}
            onChange={(value) => {
              if (value === "en" || value === "zh-CN") {
                setLanguage(value);
              }
            }}
          >
            {languageOptions.map((option) => (
              <RadioListItem
                key={option.value}
                value={option.value}
                label={option.label}
                description={t(option.description)}
              />
            ))}
          </RadioList>
        </Card>
        <Text as="p" type="supporting">
          {t("The language applies immediately. Untranslated screens stay in English.")}
        </Text>
      </VStack>
      <AppearanceSettingsSection />
    </VStack>
  );
}

function SettingsContent({
  section,
  onSectionChange,
  onClose,
  compact,
}: {
  section: SettingsSection;
  onSectionChange: (section: SettingsSection) => void;
  onClose: () => void;
  compact: boolean;
}) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const updateStatus = useUpdateStatus();
  const updateIndicator =
    updateStatus?.state === "ready" ? (
      <Token
        size="sm"
        color="green"
        label={t("Ready")}
        description={t("Update ready to install")}
      />
    ) : updateStatus?.state === "available" || updateStatus?.state === "downloading" ? (
      <Token
        size="sm"
        color="blue"
        label={t("Update")}
        description={t("Update available")}
      />
    ) : undefined;
  const [tab, setTab] = useState<AuthTab>("subscription");
  const [apiKeyFilter, setApiKeyFilter] = useState("");
  const contentRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    contentRef.current?.scrollTo({ top: 0 });
  }, [section]);
  const statusQuery = useQuery({
    queryKey: providerAuthStatusQueryKey,
    queryFn: listProviderAuthStatus,
  });

  const providers = statusQuery.data?.providers ?? [];
  const subscriptionProviders = useMemo(
    () => providers.filter((provider) => showsSubscriptionCard(provider)),
    [providers],
  );
  const visibleApiKeyProviders = useMemo(() => {
    const query = apiKeyFilter.trim().toLowerCase();
    return providers.filter((provider) => {
      if (!provider.supportsApiKey) {
        return false;
      }
      if (!query) {
        return true;
      }
      return (
        provider.label.toLowerCase().includes(query) ||
        provider.id.toLowerCase().includes(query)
      );
    });
  }, [apiKeyFilter, providers]);

  const providerLabels = useMemo(
    () =>
      Object.fromEntries(
        providers.map((provider) => [provider.id, provider.label]),
      ),
    [providers],
  );
  const refresh = () => {
    void queryClient.invalidateQueries({
      queryKey: providerAuthStatusQueryKey,
    });
    void queryClient.invalidateQueries({
      queryKey: ["environment-preflight-report"],
    });
  };

  return (
    <Layout
      padding={4}
      style={{
        height: compact ? "100dvh" : "min(85dvh, calc(var(--spacing-10) * 17))",
      }}
      header={
        <VStack gap={0}>
          <DialogHeader title={t("Settings")} onOpenChange={onClose} hasDivider />
          {compact ? (
            <TabList
              aria-label={t("Settings sections")}
              value={section}
              onChange={(value) => onSectionChange(value as SettingsSection)}
              layout="fill"
              hasDivider
            >
              {settingsSections.map((item) => (
                <Tab
                  key={item.id}
                  value={item.id}
                  label={item.id === "about" ? t("About") : t(item.label)}
                  endContent={item.id === "about" ? updateIndicator : undefined}
                  style={{
                    paddingInline: "var(--spacing-2)",
                    height: updateIndicator
                      ? "calc(var(--spacing-8) * 2)"
                      : undefined,
                    flexDirection: "column",
                    gap: "var(--spacing-1)",
                  }}
                />
              ))}
            </TabList>
          ) : null}
        </VStack>
      }
      start={
        compact ? undefined : (
          <LayoutPanel
            padding={2}
            width="calc(var(--spacing-10) * 7)"
            hasDivider
          >
            <SideNav aria-label={t("Settings sections")} style={{ width: "100%" }}>
              <VStack gap={1}>
                {settingsSections.map(({ id, label, icon: Icon }) => (
                  <SideNavItem
                    key={id}
                    label={t(label)}
                    endContent={id === "about" ? updateIndicator : undefined}
                    icon={
                      <Icon
                        aria-hidden="true"
                        style={{
                          width: "var(--spacing-4)",
                          height: "var(--spacing-4)",
                        }}
                      />
                    }
                    isSelected={section === id}
                    onClick={() => onSectionChange(id)}
                  />
                ))}
              </VStack>
            </SideNav>
          </LayoutPanel>
        )
      }
    >
      <LayoutContent ref={contentRef} padding={compact ? 4 : 6}>
        <VStack gap={6}>
          <VStack
            style={{ display: section === "providers" ? undefined : "none" }}
          >
            <VStack
              as="section"
              aria-labelledby="settings-providers-heading"
              gap={3}
            >
              <VStack gap={2}>
                <Heading level={2} id="settings-providers-heading">
                  {t("Providers")}
                </Heading>
                <Text as="p" type="supporting">
                  {t("Configure model credentials. Keys are stored in Pi")}{" "}
                  <code>auth.json</code>{" "}
                  {t("and never shown in full after save.")}
                </Text>
                {statusQuery.data ? (
                  <Text as="p" type="supporting">
                    {t("{count} providers configured", {
                      count: statusQuery.data.configuredCount,
                    })}
                  </Text>
                ) : null}
              </VStack>

              <VStack>
                <TabList
                  hasDivider
                  value={tab}
                  onChange={(value) => {
                    if (value === "subscription" || value === "api_key") {
                      setTab(value);
                    }
                  }}
                >
                  <Tab value="subscription" label={t("Subscription")} />
                  <Tab value="api_key" label={t("API Key")} />
                </TabList>
                {tab === "subscription" ? (
                  <VStack
                    gap={3}
                    style={{ marginBlockStart: "var(--spacing-4)" }}
                  >
                    <Text as="p" type="supporting">
                      {t(
                        "Log in with a provider subscription via Pi OAuth (browser). Uses the same Pi",
                      )}{" "}
                      <code>auth.json</code> {t("as the local TUI.")}
                    </Text>
                    {statusQuery.isLoading ? (
                      <Text as="p" type="supporting">
                        {t("Loading…")}
                      </Text>
                    ) : (
                      subscriptionProviders.map((provider) => (
                        <ProviderSubscriptionCard
                          key={provider.id}
                          provider={provider}
                          onSaved={refresh}
                        />
                      ))
                    )}
                  </VStack>
                ) : (
                  <VStack
                    gap={3}
                    style={{ marginBlockStart: "var(--spacing-4)" }}
                  >
                    <Text as="p" type="supporting">
                      {t("Paste an API key for a provider that accepts one.")}
                    </Text>
                    <TextInput
                      label={t("Filter providers")}
                      isLabelHidden
                      placeholder={t("Filter providers")}
                      value={apiKeyFilter}
                      onChange={setApiKeyFilter}
                      width="100%"
                    />
                    {statusQuery.isLoading ? (
                      <Text as="p" type="supporting">
                        {t("Loading…")}
                      </Text>
                    ) : (
                      visibleApiKeyProviders.map((provider) => (
                        <ProviderApiKeyCard
                          key={provider.id}
                          provider={provider}
                          onSaved={refresh}
                        />
                      ))
                    )}
                  </VStack>
                )}
              </VStack>

              <div style={{ marginBlockStart: "var(--spacing-6)" }}>
                <CustomProvidersSection />
              </div>

              {statusQuery.isError ? (
                <Text
                  as="p"
                  type="supporting"
                  role="alert"
                  style={{ color: "var(--danger)" }}
                >
                  {statusQuery.error instanceof Error
                    ? statusQuery.error.message
                    : t("Could not load provider status.")}
                </Text>
              ) : null}
            </VStack>
          </VStack>
          <VStack
            style={{ display: section === "models" ? undefined : "none" }}
          >
            <ModelVisibilitySection
              active={section === "models"}
              providerLabels={providerLabels}
            />
          </VStack>
          <VStack
            style={{ display: section === "mcp" ? undefined : "none" }}
          >
            <McpSettingsSection enabled={section === "mcp"} />
          </VStack>
          <VStack
            style={{ display: section === "chats" ? undefined : "none" }}
          >
            <ChatsSettingsSection enabled={section === "chats"} />
          </VStack>
          <VStack
            style={{ display: section === "general" ? undefined : "none" }}
          >
            <GeneralSettingsSection />
          </VStack>
          <VStack style={{ display: section === "changelog" ? undefined : "none" }}>
            <ChangelogSection />
          </VStack>
          <VStack style={{ display: section === "about" ? undefined : "none" }}>
            <AboutUpdatesSection />
          </VStack>
        </VStack>
      </LayoutContent>
    </Layout>
  );
}

const settingsSections = [
  { id: "general", label: "General", icon: AnimatedSettings },
  { id: "providers", label: "Providers", icon: AnimatedKey },
  { id: "models", label: "Models", icon: AnimatedRobot },
  { id: "mcp", label: "MCP", icon: AnimatedPuzzle },
  { id: "chats", label: "Chats", icon: AnimatedMessage },
  { id: "changelog", label: "Changelog", icon: AnimatedFile },
  { id: "about", label: "About & Updates", icon: AnimatedInformationCircle },
] as const;

export function SettingsDialog() {
  const { t } = useTranslation();
  const { section, openSettings, closeSettings } = useSettingsDialog();
  const compact = useMediaQuery("(max-width: 640px)");
  const isOpen = section !== null;
  const returnFocusRef = useRef<HTMLElement | null>(null);

  // DialogHeader focuses its title in a passive effect before Dialog records
  // the opener. Capture it during layout, then restore after Dialog closes.
  useLayoutEffect(() => {
    if (isOpen)
      returnFocusRef.current = document.activeElement as HTMLElement | null;
  }, [isOpen]);
  useEffect(() => {
    if (!isOpen) {
      if (returnFocusRef.current?.isConnected) returnFocusRef.current.focus();
      returnFocusRef.current = null;
    }
  }, [isOpen]);

  return (
    <Dialog
      aria-label={t("Settings")}
      data-testid="settings-dialog"
      isOpen={isOpen}
      onOpenChange={(isOpen) => {
        if (!isOpen) closeSettings();
      }}
      purpose="form"
      width="calc(var(--spacing-10) * 22)"
      maxHeight="90dvh"
      variant={compact ? "fullscreen" : "standard"}
      padding={4}
    >
      {section ? (
        <SettingsContent
          section={section}
          onSectionChange={openSettings}
          onClose={closeSettings}
          compact={compact}
        />
      ) : null}
    </Dialog>
  );
}

export type { ProviderAuthId };
