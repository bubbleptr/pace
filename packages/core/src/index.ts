// @pace/core — shared kernel: the contracts crossing the renderer ↔ utilityProcess
// seam. The barrel is the only public surface; do not deep-import core internals.
// See docs/adr/0014-shared-kernel-core.md.

export type {
  MessageRole,
  SessionContentPart,
  TokenUsage,
  CostBreakdown,
  SessionTurn,
  SessionDetail,
  ModelUsage,
  NamedCount,
  Title,
  SessionPresence,
  SessionSummary,
} from "./session";

export type {
  ConfigInventory,
  CatalogPackage,
  PackageCatalogPage,
  ResourceInfo,
  PackageInfo,
} from "./config";

export {
  ENVIRONMENT_PREFLIGHT_DOCS,
  type EnvironmentPreflightCheckId,
  type EnvironmentPreflightCheckSeverity,
  type EnvironmentPreflightCheckStatus,
  type EnvironmentPreflightCheck,
  type EnvironmentPreflightReport,
  type EnvironmentPreflightStatus,
} from "./environment-preflight";

export {
  FEATURED_PROVIDER_ORDER,
  LEGACY_SUBSCRIPTION_PROVIDERS,
  PROVIDER_DISPLAY_OVERRIDES,
  classifyProviderFailure,
  describeProviderFailure,
  showsSubscriptionCard,
  sortProvidersForDisplay,
  type ProviderAuthId,
  type ProviderAuthMode,
  type ProviderAuthStatusItem,
  type ProviderAuthStatusReport,
  type ProviderConnectionTestResult,
  type ProviderFailureKind,
} from "./provider-auth";

export {
  CUSTOM_PROVIDER_API_FORMATS,
  customProviderKeyHint,
  isCustomProviderApiFormat,
  type CustomProviderApiFormat,
  type CustomProviderConfig,
  type CustomProviderListItem,
  type CustomProviderModel,
  type CustomProviderReport,
  type CustomProviderUpsertInput,
} from "./custom-providers";

export type { ExecutionCheckoutGitClient } from "./checkout";

export type {
  ProjectGitSummary,
  SessionChanges,
  SessionChangesState,
  SessionChangedFile,
  SessionChangedFileKind,
} from "./session-changes";

export type {
  SessionDirectoryEntry,
  SessionDirectoryEntryKind,
  SessionDirectoryListing,
  SessionFileContent,
  SessionFileResolution,
} from "./session-files";

export {
  surfaceForMessagePart,
  shouldJournalRuntimeEvent,
  AGENT_STATUS_SURFACES,
  type AgentRunPhase,
  type AgentBodyMode,
  type AgentSurface,
  type AgentEventOrigin,
  type AgentRunTrigger,
  type AgentRunOutcome,
  type AgentMessagePartType,
  type AgentStatusCode,
  type AgentMessagePartSnapshot,
  type AgentRuntimeEvent,
} from "./agent-runtime-event";

export {
  isSettledSubagentState,
  subagentPhaseForTransition,
  emptySubagentLookup,
  indexSubagentRecords,
  applySubagentRecord,
  lookupSubagentByOwnerToolCallId,
  lookupSubagentByControlId,
  subagentAdvertisesControl,
  type SubagentSource,
  type SubagentState,
  type SubagentUsage,
  type SubagentCapabilities,
  type SubagentRecord,
  type SubagentEventPhase,
  type SubagentLookup,
  type SubagentControlId,
} from "./subagent";

export {
  AUTOCOMPLETE_SEPARATOR_REGEX,
  PI_TUI_BUILTIN_COMMANDS,
  sortPromptCommands,
  type PromptCommand,
  type PromptCommandCatalog,
  type PromptCommandKind,
  type WorkspaceFileMatch,
  type WorkspaceFileSearchResult,
} from "./prompt-catalog";

export {
  parseRuntimePromptImages,
  promptImageDataUrl,
  toPiImageContent,
  clonePromptImages,
  type RuntimePromptImage,
} from "./prompt-image";

export {
  CHAT_PROJECT_ID,
  createRuntimeGatewaySequencer,
  type PrepareChatWorkspaceResult,
  type AddLocalResourceInput,
  type AddLocalResourceResult,
  type PackageSourceInput,
  type UpdatePackageInput,
  type SetResourceEnabledInput,
  type PackageProgressEvent,
  type PackageActionResult,
  type RemovePackageResult,
  type CheckPackageUpdatesResult,
  type RuntimeGatewayRequest,
  type RuntimeGatewayResponse,
  type RuntimeGatewayEventPayload,
  type ModelCatalogInvalidatedPayload,
  type WorkspaceInvalidatedPayload,
  type RuntimeGatewayEventEnvelope,
  type RuntimeGatewayEventInput,
  type RuntimeGatewaySummary,
  type RuntimeContextUsage,
  type RuntimeFollowUpMode,
  type RuntimeThinkingLevel,
  type RuntimeModelInputModality,
  compareModelCapabilities,
  type RuntimeModelCapability,
  type RuntimeModelSelection,
  type RuntimeModelControls,
  type ModelCatalogRefreshResult,
  type RuntimeGatewaySnapshot,
  type RuntimeGatewayQueuedMessage,
  type RuntimeGatewayQueueMutationResult,
  type RuntimeToolSchema,
  type RuntimeToolSchemas,
  type RuntimeGatewaySequencer,
  type RuntimeGatewaySequencerOptions,
} from "./runtime-gateway";

export {
  thinkingLevelOrder,
  thinkingLevelsForModel,
  capabilityFromModel,
  defaultSelection,
  type CatalogModel,
} from "./model-capabilities";

export {
  formatBrowserComments,
  resolveCommentCropRect,
  type BrowserAnnotationElement,
  type BrowserAnnotationViewport,
  type BrowserComment,
} from "./browser-annotation";

export type {
  McpExposure,
  McpServerState,
  McpServerConfigItem,
  McpConfigReport,
  McpServerProbe,
  McpProbeReport,
  McpActionResult,
  McpAddServerInput,
} from "./mcp-servers";
