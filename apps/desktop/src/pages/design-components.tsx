import { Component, useEffect, useRef, useState, type ReactNode } from "react";
import { GallerySection } from "@/pages/design";
import { DesignComponentBrowser, type ComponentExample } from "@/pages/design-component-browser";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { Text } from "@astryxdesign/core/Text";
import { PaceWordmark } from "@/shared/ui/pace-wordmark";
import { DotMatrix } from "@/shared/ui/dot-matrix";
import { PiHeatmap } from "@/shared/ui/pi-heatmap";
import { PiKpi } from "@/shared/ui/pi-kpi";
import { PiLineChart, PiSparkline } from "@/shared/ui/pi-line-chart";
import {
  SessionDock,
  SessionDockTrigger,
} from "@/shared/ui/session-dock/session-dock";
import {
  SessionSurfaceBar,
  SessionSurfaceTabs,
} from "@/shared/ui/session-dock/surface-bar";
import {
  sessionSurfaces,
  type SessionSurfaceId,
} from "@/shared/ui/session-dock/surface-registry";
import { PiTrajectoryLedger } from "@/shared/ui/pi-trajectory-ledger";
import {
  PiTrajectoryInspector,
  type TrajectoryInspectorTab,
} from "@/shared/ui/pi-trajectory-inspector";
import {
  PiTrajectoryStrip,
  stripSegmentsFromTurns,
  type SegmentRange,
  type StripWidthMode,
} from "@/shared/ui/pi-trajectory-strip";
import { buildTrajectoryRuns, buildTrajectoryTurns, type TrajectoryStep } from "@/entities/session/trajectory-model";
import type { SessionTurn } from "@pace/core";
import { ChatChainOfThought } from "@/shared/ui/chat/chat-chain-of-thought";
import { ChatInlinePager } from "@/shared/ui/chat/chat-inline-pager";
import { ChatPixelLoader } from "@/shared/ui/chat/chat-pixel-loader";
import { ChatStatusLine } from "@/shared/ui/chat/chat-status-line";
import { ChatThoughtStep, type ChatThoughtStepItem } from "@/shared/ui/chat/chat-thought-step";
import { ChatToolStep, type ChatToolStepItem } from "@/shared/ui/chat/chat-tool-step";
import { ChatToolKindIcon, type ToolKind } from "@/shared/ui/chat/chat-tool-kind";
import { ChatThoughtMarkdown } from "@/shared/ui/chat/chat-thought-markdown";
import {
  ChatChainOfThoughtRail,
  type ChainOfThoughtRailPart,
} from "@/shared/ui/chat/chat-chain-of-thought-rail";
import { ChatCodeBlock } from "@/shared/ui/chat/chat-code-block";
import { ChatConversation } from "@/shared/ui/chat/chat-conversation";
import { ChatMarkdown, ChatStreamMarkdown } from "@/shared/ui/chat/chat-markdown";
import { ChatMessage, ChatMessageActions } from "@/shared/ui/chat/chat-message";
import { UserPromptContent } from "@/widgets/live-chat/user-prompt-content";
import { ChatRunFailure } from "@/shared/ui/chat/chat-run-failure";
import { ChatContextChange } from "@/shared/ui/chat/chat-context-change";
import {
  ChatPromptInput,
  type ChatPromptInputHandle,
} from "@/shared/ui/chat/chat-prompt-input";
import { ChatPromptSuggestion } from "@/shared/ui/chat/chat-prompt-suggestion";
import { ChatQueuedMessage } from "@/shared/ui/chat/chat-queued-message";
import {
  ChatTool,
  ChatToolGroup,
  type ToolPartState,
} from "@/shared/ui/chat/chat-tool";
import { TextShimmer } from "@/shared/ui/chat/text-shimmer";
import { BrowserSurface, type BrowserSurfaceState } from "@/shared/ui/browser/browser-surface";
import { ContextUsageMeter } from "@/shared/ui/context-usage-meter";
import {
  TerminalView,
  type TerminalViewHandle,
} from "@/shared/ui/terminal/terminal-view";
import { ModelSelectorControl } from "@/entities/model/model-selector/model-selector-control";
import { ComposerAttachmentDrawer } from "@/shared/ui/composer-attachments/composer-attachment-drawer";
import { ComposerInsertMenu } from "@/shared/ui/composer-attachments/composer-insert-menu";
import { Button } from "@astryxdesign/core/Button";
import { IconButton } from "@astryxdesign/core/IconButton";
import * as Icons from "@/shared/ui/icons";
import type { PromptCommand, RuntimeModelControls } from "@pace/core";
import { insertCatalogs, leadingCommandMatch, mergeCommandTrigger } from "@/entities/prompt-command";
import { atTrigger } from "@/entities/workspace-file";

/**
 * Layer 3 of the design gallery: every reusable Pace component in
 * shared/ui, all variants and typical states, fed with inline fixtures.
 * AGENTS.md requires every new shared/ui component to register here.
 */

function Variant({ caption, children }: { caption: string; children: ReactNode }) {
  return (
    <VStack role="group" aria-label={caption} gap={0} style={{
      minWidth: 0, maxWidth: "100%", flex: "1 1 auto",
      border: "var(--border-width-1, thin) solid var(--separator)",
      borderRadius: "var(--radius-container)",
    }}>
      <Text type="label" style={{
        padding: "var(--spacing-3) var(--spacing-4)",
        background: "var(--surface-muted)",
        borderRadius: "var(--radius-container) var(--radius-container) 0 0",
        borderBottom: "var(--border-width-1, thin) solid var(--separator)",
      }}>{caption}</Text>
      <VStack padding={4} style={{ minWidth: 0, overflowX: "auto" }}>
        {children}
      </VStack>
    </VStack>
  );
}

class GalleryErrorBoundary extends Component<
  { name: string; children: ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <section aria-label={`${this.props.name} error`}>
          <h2 className="text-sm font-semibold text-danger">{this.props.name} crashed</h2>
          <pre className="whitespace-pre-wrap text-[11px] text-danger">
            {this.state.error.stack ?? this.state.error.message}
          </pre>
        </section>
      );
    }

    return this.props.children;
  }
}

function VariantRow({ children }: { children: ReactNode }) {
  return <HStack wrap="wrap" gap={4} vAlign="stretch" style={{ minWidth: 0 }}>{children}</HStack>;
}

function PiKpiGallery() {
  return (
    <GallerySection title="PiKpi">
      <VariantRow>
        <Variant caption="layout=stacked">
          <PiKpi
            formatOptions={{ style: "currency", currency: "USD" }}
            label="Total cost"
            value={0.042137}
          />
        </Variant>
        <Variant caption="layout=inline">
          <PiKpi
            formatOptions={{ notation: "compact" }}
            label="Tokens"
            layout="inline"
            value={18_420}
          />
        </Variant>
        <Variant caption="with delta">
          <PiKpi
            delta={<span className="text-xs text-success">+12%</span>}
            label="Sessions"
            value={42}
          />
        </Variant>
        <Variant caption="no value">
          <PiKpi label="Pending metric" />
        </Variant>
        <Variant caption="with footer sparkline">
          <div className="w-56">
            <PiKpi
              delta="+18% vs previous 30 days"
              footer={<PiSparkline values={[2, 3, 1, 4, 6, 5, 9]} />}
              formatOptions={{ style: "currency", currency: "USD" }}
              label="Cost"
              value={129.88}
            />
          </div>
        </Variant>
      </VariantRow>
    </GallerySection>
  );
}

const lineChartPoints = ["Jun 1", "Jun 2", "Jun 3", "Jun 4", "Jun 5", "Jun 6", "Jun 7"].map((label, index) => ({
  key: label,
  label,
  value: [1.2, 0, 3.4, 2.1, 0.6, 8.9, 2.4][index],
}));

function PiLineChartGallery() {
  return (
    <GallerySection title="PiLineChart">
      <VariantRow>
        <Variant caption="single series with hover tooltip">
          <div className="w-96">
            <PiLineChart
              aria-label="Daily cost demo"
              height={160}
              points={lineChartPoints}
              renderTooltip={(point) => (
                <Text as="p" display="block" type="supporting">
                  {point.label}: ${point.value.toFixed(2)}
                </Text>
              )}
              valueFormatter={(value) => `$${value}`}
            />
          </div>
        </Variant>
        <Variant caption="empty (no data), custom label">
          <div className="w-96">
            <PiLineChart aria-label="Empty demo chart" emptyLabel="No usage in this range" height={96} points={[]} />
          </div>
        </Variant>
        <Variant caption="PiSparkline (decorative)">
          <div className="w-40">
            <PiSparkline values={[3, 5, 2, 8, 6, 9, 4]} />
          </div>
        </Variant>
      </VariantRow>
    </GallerySection>
  );
}

const heatmapRows = ["Mon", "Tue", "Wed"].map((label) => ({ key: label.toLowerCase(), label }));
const heatmapColumns = Array.from({ length: 12 }, (_, hour) => ({
  key: String(hour),
  label: hour % 6 === 0 ? `${String(hour).padStart(2, "0")}:00` : undefined,
}));
const heatmapValues = [
  [0, 0, 1, 3, 5, 2, 0, 0, 4, 9, 1, 0],
  [1, 0, 0, 2, 2, 6, 7, 0, 0, 1, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
];

function PiHeatmapGallery() {
  return (
    <GallerySection title="PiHeatmap">
      <VariantRow>
        <Variant caption="weekday × hour, six sequential levels, hover tooltip">
          <div className="w-96">
            <PiHeatmap
              aria-label="Rhythm demo"
              cellLabel={(row, column, value) => `${row.label} ${column.key}:00: ${value}`}
              columns={heatmapColumns}
              levelOf={(value) => (value === 0 ? 0 : Math.min(5, Math.ceil(value / 2)))}
              renderTooltip={(row, column, value) => (
                <Text as="p" display="block" type="supporting">
                  {row.label} {column.key}:00 · {value}
                </Text>
              )}
              rows={heatmapRows}
              values={heatmapValues}
            />
          </div>
        </Variant>
        <Variant caption="all empty">
          <div className="w-96">
            <PiHeatmap
              aria-label="Empty rhythm demo"
              cellLabel={(row, column) => `${row.label} ${column.key}:00: none`}
              columns={heatmapColumns}
              levelOf={() => 0}
              rows={heatmapRows}
              values={heatmapRows.map(() => heatmapColumns.map(() => 0))}
            />
          </div>
        </Variant>
      </VariantRow>
    </GallerySection>
  );
}


const galleryTerminalInstances = [
  { id: "term-1", label: "Terminal 1", hint: "/work/pace" },
  { id: "term-2", label: "Terminal 2", hint: "/work/pace/apps/desktop" },
  { id: "term-3", label: "Terminal 3", hint: "/work/pace", isExited: true },
];

function SessionSurfaceTabsSample({
  items,
}: {
  items: typeof galleryTerminalInstances;
}) {
  const [activeId, setActiveId] = useState(items[0]?.id ?? null);

  return (
    <SessionSurfaceTabs
      activeId={activeId}
      addLabel="New terminal"
      icon={Icons.Terminal}
      items={items}
      aria-label="Terminal instances"
      onActiveChange={setActiveId}
      onAdd={() => {}}
      onClose={() => {}}
    />
  );
}

function SessionDockGallery() {
  const [activeSurfaceId, setActiveSurfaceId] =
    useState<SessionSurfaceId>("changes");
  const [isOpen, setIsOpen] = useState(false);

  return (
    <GallerySection title="SessionDock">
      <VariantRow>
        <Variant caption="Changes active — no header: the surface's own first row states the working tree; the rail badge carries the file count">
          <div className="h-72 w-[30rem] overflow-hidden rounded-md border border-separator">
            <SessionDock
              activeSurfaceId={activeSurfaceId}
              badges={{ changes: "3" }}
              onActiveSurfaceChange={setActiveSurfaceId}
            >
              <SessionSurfaceBar
                actions={
                  <IconButton
                    icon={<Icons.RefreshCw className="size-4" />}
                    label="Refresh Session changes"
                    size="sm"
                    variant="ghost"
                    onClick={() => {}}
                  />
                }
              >
                <p className="text-xs text-muted">
                  3 files · <span className="text-success">+18</span>{" "}
                  <span className="text-danger">-4</span>
                </p>
              </SessionSurfaceBar>
              <p className="px-2 text-sm text-muted">
                {sessionSurfaces[activeSurfaceId].title} surface content — the
                panel hosts whichever surface the rail selects.
              </p>
            </SessionDock>
          </div>
        </Variant>
        <Variant caption="Terminal active — the instance strip is the surface's first row, on Chat's title baseline">
          <div className="h-72 w-[30rem] overflow-hidden rounded-md border border-separator">
            <SessionDock
              activeSurfaceId="terminal"
              badges={{ terminal: "3" }}
              onActiveSurfaceChange={() => {}}
            >
              <SessionSurfaceBar>
                <SessionSurfaceTabsSample items={galleryTerminalInstances} />
              </SessionSurfaceBar>
              <p className="px-2 text-sm text-muted">
                Session-scoped shells, edge-to-edge.
              </p>
            </SessionDock>
          </div>
        </Variant>
        <Variant caption="SessionSurfaceBar — status + actions">
          <div className="w-[24rem] rounded-md border border-separator">
            <SessionSurfaceBar
              actions={
                <IconButton
                  icon={<Icons.RefreshCw className="size-4" />}
                  label="Refresh"
                  size="sm"
                  variant="ghost"
                  onClick={() => {}}
                />
              }
            >
              <p className="text-xs text-muted">
                3 files · <span className="text-success">+18</span>{" "}
                <span className="text-danger">-4</span>
              </p>
            </SessionSurfaceBar>
          </div>
        </Variant>
        <Variant caption="SessionSurfaceBar — status only">
          <div className="w-[24rem] rounded-md border border-separator">
            <SessionSurfaceBar>
              <p className="text-xs text-muted">Working tree clean</p>
            </SessionSurfaceBar>
          </div>
        </Variant>
        <Variant caption="SessionSurfaceTabs — several instances, one exited">
          <div className="w-[24rem] rounded-md border border-separator">
            <SessionSurfaceBar>
              <SessionSurfaceTabsSample items={galleryTerminalInstances} />
            </SessionSurfaceBar>
          </div>
        </Variant>
        <Variant caption="SessionSurfaceTabs — a single instance">
          <div className="w-[24rem] rounded-md border border-separator">
            <SessionSurfaceBar>
              <SessionSurfaceTabsSample
                items={galleryTerminalInstances.slice(0, 1)}
              />
            </SessionSurfaceBar>
          </div>
        </Variant>
        <Variant caption="collapsed — panel and rail are both gone; only this toolbar toggle remains">
          <SessionDockTrigger isOpen={isOpen} onOpenChange={setIsOpen} />
        </Variant>
        <Variant caption="docked toggle — alignToRail seats it on the 44px rail axis (slot cancels the header's 1rem inset)">
          <div className="flex w-40 justify-end border-r border-separator pr-4">
            <SessionDockTrigger
              alignToRail
              isOpen={isOpen}
              onOpenChange={setIsOpen}
            />
          </div>
        </Variant>
      </VariantRow>
    </GallerySection>
  );
}

/** Inline 2x2 PNG: the gallery needs a real image source, not a live view. */
const gallerySnapshot =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAF0lEQVR4nGP8//8/AwwwMSAB7BwmJIUQDgB7pgMBfxRcVAAAAABJRU5ErkJggg==";

function GalleryBrowserSurface({
  state,
  tabs = [
    { id: "preview", label: "Browser 1" },
    { id: "docs", label: "Browser 2" },
  ],
  activeTabId = "preview",
  address = "",
  annotationCount = 0,
  canGoBack = false,
  canGoForward = false,
  isDesignMode = false,
  isLoading,
  notice,
  snapshot,
  onAddressChange,
}: {
  state: BrowserSurfaceState;
  tabs?: { id: string; label: string }[];
  activeTabId?: string | null;
  address?: string;
  annotationCount?: number;
  canGoBack?: boolean;
  canGoForward?: boolean;
  isDesignMode?: boolean;
  isLoading?: boolean;
  notice?: string;
  snapshot?: string;
  onAddressChange?: (address: string) => void;
}) {
  const noop = () => {};
  return (
    <BrowserSurface state={state}>
      <BrowserSurface.Tabs
        tabs={tabs}
        activeTabId={activeTabId}
        annotationCount={annotationCount}
        onActiveTabChange={noop}
        onAddTab={noop}
        onCloseTab={noop}
      />
      <BrowserSurface.Toolbar
        address={address}
        annotationCount={annotationCount}
        canGoBack={canGoBack}
        canGoForward={canGoForward}
        isDesignMode={isDesignMode}
        isLoading={isLoading}
        onAddressChange={onAddressChange ?? noop}
        onAddressSubmit={noop}
        onBack={noop}
        onClearAnnotations={noop}
        onDesignModeChange={noop}
        onForward={noop}
        onOpenExternal={noop}
        onReload={noop}
      />
      <BrowserSurface.Viewport notice={notice} snapshot={snapshot} onAddTab={noop} onReload={noop} />
    </BrowserSurface>
  );
}

function BrowserSurfaceGallery() {
  const [address, setAddress] = useState("localhost:5173");

  return (
    <GallerySection title="BrowserSurface">
      <VariantRow>
        <Variant caption="loading, two tabs — the active address shows progress while the native page loads">
          <div className="h-56 w-[30rem] overflow-hidden rounded-md border border-separator px-2">
            <GalleryBrowserSurface
              address={address}
              canGoBack
              isLoading
              state={{ kind: "live" }}
              onAddressChange={setAddress}
            />
          </div>
        </Variant>
        <Variant caption="annotate mode on, two comments — the marks live in the page's own overlay, and Cmd/Ctrl+Enter sends them from inside the page">
          <div className="h-56 w-[30rem] overflow-hidden rounded-md border border-separator px-2">
            <GalleryBrowserSurface
              address="http://localhost:5173/"
              annotationCount={2}
              isDesignMode
              state={{ kind: "live" }}
              tabs={[{ id: "preview", label: "Browser 1" }]}
            />
          </div>
        </Variant>
        <Variant caption="notice — one line about the last page request, in plain text: a layer here would swap the live page for a still">
          <div className="h-56 w-[30rem] overflow-hidden rounded-md border border-separator px-2">
            <GalleryBrowserSurface
              address="http://localhost:5173/"
              annotationCount={2}
              isDesignMode
              notice="No composer is open for this Session, so nothing was sent. Your comments are kept."
              state={{ kind: "live" }}
            />
          </div>
        </Variant>
        <Variant caption="live + snapshot — a DOM overlay is open, so a still of the page stands in for the native view">
          <div className="h-56 w-[30rem] overflow-hidden rounded-md border border-separator px-2">
            <GalleryBrowserSurface
              address="http://localhost:5173/"
              canGoBack
              snapshot={gallerySnapshot}
              state={{ kind: "live" }}
            />
          </div>
        </Variant>
        {[
          { caption: "empty — explicit action before creating a tab", state: { kind: "empty" } as const },
          { caption: "initializing — only checking for existing tabs", state: { kind: "empty", phase: "initializing" } as const },
          { caption: "opening — creation is pending, duplicate clicks are disabled", state: { kind: "empty", phase: "opening" } as const },
          { caption: "creation failed — stay empty and offer another attempt", notice: "The browser could not be opened.", state: { kind: "empty" } as const },
          { caption: "blank tab — created explicitly, ready for an address", hasTab: true, state: { kind: "blank" } as const },
        ].map(({ caption, hasTab, notice, state }) => (
          <Variant caption={caption} key={caption}>
            <VStack
              style={{
                height: "calc(var(--spacing-10) * 6)",
                width: "calc(var(--spacing-10) * 12)",
                overflow: "hidden",
              }}
            >
              <GalleryBrowserSurface
                activeTabId={hasTab ? "blank" : null}
                notice={notice}
                state={state}
                tabs={hasTab ? [{ id: "blank", label: "Browser 1" }] : []}
              />
            </VStack>
          </Variant>
        ))}
        <Variant caption="error — our own state, never Chromium's error page">
          <div className="h-56 w-[30rem] overflow-hidden rounded-md border border-separator px-2">
            <GalleryBrowserSurface
              address="http://localhost:5173/"
              state={{ kind: "error", message: "ERR_CONNECTION_REFUSED" }}
            />
          </div>
        </Variant>
        <Variant caption="narrow — below 1280px the dock is a Dialog portal, so the chrome goes away with the view">
          <div className="h-56 w-[30rem] overflow-hidden rounded-md border border-separator px-2">
            <GalleryBrowserSurface state={{ kind: "narrow" }} />
          </div>
        </Variant>
        <Variant caption="unsupported — browser-only dev, no Electron main process to host a view">
          <div className="h-56 w-[30rem] overflow-hidden rounded-md border border-separator px-2">
            <GalleryBrowserSurface state={{ kind: "unsupported" }} />
          </div>
        </Variant>
      </VariantRow>
    </GallerySection>
  );
}

function TerminalViewGallery() {
  const terminalRef = useRef<TerminalViewHandle>(null);

  useEffect(() => {
    // Child effects run first, so the xterm instance is already open and the
    // handle is live by the time this writes.
    terminalRef.current?.write(
      [
        "\x1b[32m$\x1b[0m bun run typecheck",
        "tsc --noEmit — clean",
        "\x1b[31mfatal:\x1b[0m not a git repository (sample output, not a live shell)",
        "",
      ].join("\r\n"),
    );
  }, []);

  return (
    <GallerySection title="TerminalView">
      <VariantRow>
        <Variant caption="live xterm mount — output written via the ref handle, chrome colors from the token bridge">
          <div className="h-48 w-[30rem] overflow-hidden rounded-md border border-separator">
            <TerminalView ref={terminalRef} className="h-full" />
          </div>
        </Variant>
      </VariantRow>
    </GallerySection>
  );
}

function galleryUsage(inputTokens: number, outputTokens: number) {
  return {
    inputTokens,
    outputTokens,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    totalTokens: inputTokens + outputTokens,
  };
}

function galleryCost(totalUsd: number) {
  return {
    inputUsd: totalUsd * 0.6,
    outputUsd: totalUsd * 0.4,
    cacheReadUsd: 0,
    cacheWriteUsd: 0,
    totalUsd,
  };
}

// Shared trajectory fixture for the Cockpit trio (Strip / Ledger / Inspector):
// four Active Runs plus an annotation — enough columns that focusing one
// swimlane block makes the outside dimming obvious. The first assistant turn
// deliberately carries no measured model duration, so the Strip has both a
// an estimated model span to show in Time mode.
const trajectorySessionTurns: SessionTurn[] = [
  {
    kind: "message",
    role: "user",
    timestamp: "2026-03-22T14:41:00.000Z",
    parts: [{ partType: "text", text: "Fix the failing formatter test.", payload: {} }],
  },
  {
    kind: "message",
    role: "assistant",
    timestamp: "2026-03-22T14:41:42.000Z",
    model: "gpt-5-codex",
    usage: {
      inputTokens: 40_000,
      outputTokens: 3_800,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      totalTokens: 43_800,
    },
    cost: { inputUsd: 0.2, outputUsd: 0.13, cacheReadUsd: 0, cacheWriteUsd: 0, totalUsd: 0.3301 },
    parts: [
      {
        partType: "thinking",
        text: "The failing assertion says the projection dropped the tool_call part after a fork.",
        payload: {},
      },
      {
        partType: "toolCall",
        name: "bash",
        payload: { id: "c1", arguments: { command: "git diff --stat" } },
      },
      {
        partType: "toolResult",
        name: "bash",
        text: "3 files changed",
        isError: false,
        durationMs: 340,
        payload: { toolCallId: "c1" },
      },
      {
        partType: "toolCall",
        name: "edit",
        payload: { id: "c2", arguments: { path: "src/utils/formatDate.ts" } },
      },
      {
        partType: "toolResult",
        name: "edit",
        text: "patch failed to apply",
        isError: true,
        durationMs: 12_400,
        payload: { toolCallId: "c2" },
      },
      { partType: "text", text: "Patch conflict — retrying with a narrower edit.", payload: {} },
    ],
  },
  {
    kind: "annotation",
    title: "Model changed",
    timestamp: "2026-03-22T14:42:00.000Z",
    model: "claude-fable-5",
    parts: [{ partType: "model_change", payload: { model: "claude-fable-5" } }],
  },
  {
    kind: "message",
    role: "user",
    timestamp: "2026-03-22T14:42:30.000Z",
    parts: [{ partType: "text", text: "继续，把格式化函数的回归测试补上。", payload: {} }],
  },
  {
    kind: "message",
    role: "assistant",
    timestamp: "2026-03-22T14:43:03.000Z",
    model: "claude-fable-5",
    usage: {
      inputTokens: 51_000,
      outputTokens: 900,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      totalTokens: 51_900,
    },
    cost: { inputUsd: 0.24, outputUsd: 0.04, cacheReadUsd: 0, cacheWriteUsd: 0, totalUsd: 0.28 },
    parts: [
      {
        partType: "toolCall",
        name: "grep",
        payload: { id: "c3", arguments: { pattern: "remapToolCallId" } },
      },
    ],
  },
  {
    kind: "message",
    role: "user",
    timestamp: "2026-03-22T14:44:00.000Z",
    parts: [{ partType: "text", text: "也把日期 helper 的时区边界补上。", payload: {} }],
  },
  {
    kind: "message",
    role: "assistant",
    modelDurationMs: 16_000,
    timestamp: "2026-03-22T14:44:28.000Z",
    model: "claude-fable-5",
    usage: galleryUsage(62_000, 1_400),
    cost: galleryCost(0.31),
    parts: [
      { partType: "thinking", text: "Need the existing helper and its tests first.", payload: {} },
      {
        partType: "toolCall",
        name: "read_file",
        payload: { id: "c4", arguments: { path: "src/utils/formatDate.ts" } },
      },
      {
        partType: "toolResult",
        name: "read_file",
        text: "export function formatDate(value: Date) { return value.toISOString(); }",
        isError: false,
        durationMs: 180,
        payload: { toolCallId: "c4" },
      },
      {
        partType: "toolCall",
        name: "read_file",
        payload: { id: "c5", arguments: { path: "src/utils/formatDate.test.ts" } },
      },
      {
        partType: "toolResult",
        name: "read_file",
        text: "it('formats UTC', () => { expect(formatDate(d)).toBe('…'); });",
        isError: false,
        durationMs: 90,
        payload: { toolCallId: "c5" },
      },
      { partType: "text", text: "Helper is UTC-only. Adding an explicit timezone argument.", payload: {} },
    ],
  },
  {
    kind: "message",
    role: "user",
    timestamp: "2026-03-22T14:45:10.000Z",
    parts: [{ partType: "text", text: "跑一下测试，确认没把旧调用方弄坏。", payload: {} }],
  },
  {
    kind: "message",
    role: "assistant",
    modelDurationMs: 14_000,
    timestamp: "2026-03-22T14:45:40.000Z",
    model: "claude-fable-5",
    usage: galleryUsage(64_200, 2_100),
    cost: galleryCost(0.36),
    parts: [
      { partType: "thinking", text: "Patch the helper, then run the focused test file.", payload: {} },
      {
        partType: "toolCall",
        name: "edit",
        payload: { id: "c6", arguments: { path: "src/utils/formatDate.ts" } },
      },
      {
        partType: "toolResult",
        name: "edit",
        text: "updated formatDate to accept timeZone",
        isError: false,
        durationMs: 40,
        payload: { toolCallId: "c6" },
      },
      {
        partType: "toolCall",
        name: "bash",
        payload: { id: "c7", arguments: { command: "bun test src/utils/formatDate.test.ts" } },
      },
      {
        partType: "toolResult",
        name: "bash",
        text: "4 pass, 0 fail",
        isError: false,
        durationMs: 2_800,
        payload: { toolCallId: "c7" },
      },
      { partType: "text", text: "Tests are green. Ready to ship the helper + the original formatter fix.", payload: {} },
    ],
  },
];

const trajectoryTurns = buildTrajectoryTurns(trajectorySessionTurns);
const trajectoryRuns = buildTrajectoryRuns(trajectoryTurns);

function PiTrajectoryLedgerGallery() {
  const [selectedStepId, setSelectedStepId] = useState<string | undefined>("t1-s1");

  return (
    <GallerySection title="PiTrajectoryLedger">
      <div className="flex max-w-3xl flex-col gap-4">
        <Variant caption="Run headers + Turn boundary dots + badge rows (request → result); click moves the Playhead, rows never expand">
          <div className="rounded-md border border-separator">
            <PiTrajectoryLedger
              runs={trajectoryRuns}
              selectedStepId={selectedStepId}
              onSelectedStepChange={setSelectedStepId}
            />
          </div>
        </Variant>
        <Variant caption="focus-dimmed rows outside a tools block (same Run stays, other steps grey)">
          <div className="rounded-md border border-separator">
            <PiTrajectoryLedger
              runs={trajectoryRuns}
              isStepDimmed={(step) => step.kind !== "tool"}
            />
          </div>
        </Variant>
        <Variant caption="empty">
          <div className="rounded-md border border-separator">
            <PiTrajectoryLedger emptyLabel="No trajectory entries." runs={[]} />
          </div>
        </Variant>
      </div>
    </GallerySection>
  );
}

const galleryStripSegments = stripSegmentsFromTurns(trajectoryTurns);
const defaultGalleryFocus: SegmentRange = (() => {
  const midTools = galleryStripSegments.findIndex(
    (segment, index) => segment.lane === "tools" && index > 3,
  );
  return midTools >= 0 ? [midTools, midTools] : [1, 1];
})();

// Two runs sized so the Time-mode encoding is readable at a glance: Run 1's
// model call is bracketed by Pi's stamps, Run 2's is not. The shared Cockpit
// fixture also mixes both, but its estimated spans collapse to slivers.
const stripTimingTurns: SessionTurn[] = [
  {
    kind: "message",
    role: "user",
    timestamp: "2026-03-22T10:00:00.000Z",
    parts: [{ partType: "text", text: "Recorded model call.", payload: {} }],
  },
  {
    kind: "message",
    role: "assistant",
    modelDurationMs: 12_000,
    timestamp: "2026-03-22T10:00:14.000Z",
    model: "claude-fable-5",
    parts: [
      { partType: "thinking", text: "Read the helper first.", payload: {} },
      { partType: "toolCall", name: "bash", payload: { id: "s1", arguments: { command: "ls" } } },
      {
        partType: "toolResult",
        name: "bash",
        text: "src",
        isError: false,
        durationMs: 4_000,
        payload: { toolCallId: "s1" },
      },
    ],
  },
  {
    kind: "message",
    role: "user",
    timestamp: "2026-03-22T10:00:20.000Z",
    parts: [{ partType: "text", text: "Session without model stamps.", payload: {} }],
  },
  {
    kind: "message",
    role: "assistant",
    timestamp: "2026-03-22T10:00:38.000Z",
    model: "claude-fable-5",
    parts: [
      { partType: "thinking", text: "Same shape, older session.", payload: {} },
      { partType: "toolCall", name: "bash", payload: { id: "s2", arguments: { command: "ls" } } },
      {
        partType: "toolResult",
        name: "bash",
        text: "src",
        isError: false,
        durationMs: 4_000,
        payload: { toolCallId: "s2" },
      },
    ],
  },
  {
    kind: "message",
    role: "user",
    timestamp: "2026-03-22T10:00:52.000Z",
    parts: [{ partType: "text", text: "Thanks.", payload: {} }],
  },
];

const stripTimingTrajectoryTurns = buildTrajectoryTurns(stripTimingTurns);
const denseStripTurns = buildTrajectoryTurns(
  Array.from({ length: 727 }, (_, index) => ({
    kind: "message" as const,
    role: index % 2 ? "assistant" as const : "user" as const,
    parts: [{ partType: "text" as const, text: `Step ${index + 1}`, payload: {} }],
  })),
);

function PiTrajectoryStripTimeVariant() {
  const [widthMode, setWidthMode] = useState<StripWidthMode>("duration");

  return (
    <Variant caption="Time mode · mixed truth: solid = span Pi recorded — Run 1's model call, and the input wait up to it opening; hatched = estimated (Run 2: older session, unbracketed call, so neither its model span nor the wait before it can be measured)">
      <div className="rounded-md border border-separator bg-surface-muted/25 px-3 py-2">
        <PiTrajectoryStrip
          turns={stripTimingTrajectoryTurns}
          widthMode={widthMode}
          onSelect={() => {}}
          onWidthModeChange={setWidthMode}
        />
      </div>
    </Variant>
  );
}

function PiTrajectoryStripGallery() {
  const [widthMode, setWidthMode] = useState<StripWidthMode>("steps");
  const [range, setRange] = useState<SegmentRange | undefined>(defaultGalleryFocus);
  const [selectedStepId, setSelectedStepId] = useState<string | undefined>(
    galleryStripSegments[defaultGalleryFocus[0]]?.stepIds[0],
  );
  const focusedStepIds = new Set(
    (range ? galleryStripSegments.slice(range[0], range[1] + 1) : []).flatMap(
      (segment) => segment.stepIds,
    ),
  );

  return (
    <GallerySection title="PiTrajectoryStrip">
      <div className="flex max-w-3xl flex-col gap-4">
        <Variant caption="Input / Model / Tools swimlanes · hover = scrub cursor · click = one block · drag = contiguous blocks · columns outside the box dim">
          <div className="rounded-md border border-separator bg-surface-muted/25 px-3 py-2">
            <PiTrajectoryStrip
              selectedStepId={selectedStepId}
              selectedRange={range}
              turns={trajectoryTurns}
              widthMode={widthMode}
              onBrush={setRange}
              onSelect={(_, stepId) => setSelectedStepId(stepId)}
              onWidthModeChange={setWidthMode}
            />
          </div>
          <div className="mt-3 max-h-64 overflow-y-auto rounded-md border border-separator">
            <PiTrajectoryLedger
              runs={trajectoryRuns}
              selectedStepId={selectedStepId}
              isStepDimmed={range ? (step) => !focusedStepIds.has(step.id) : undefined}
              onSelectedStepChange={setSelectedStepId}
            />
          </div>
        </Variant>
        <PiTrajectoryStripTimeVariant />
        <Variant caption="密集轨迹 · 727 段随容器压缩，完整保留尾部与模式切换">
          <PiTrajectoryStrip
            turns={denseStripTurns}
            widthMode={widthMode}
            onSelect={() => {}}
            onWidthModeChange={setWidthMode}
          />
        </Variant>
      </div>
    </GallerySection>
  );
}

function PiTrajectoryInspectorGallery() {
  const errorStep = trajectoryTurns[1].steps.find((step) => step.isError);
  const [tab, setTab] = useState<TrajectoryInspectorTab>("Summary");
  const agentStep: TrajectoryStep = {
    id: "agent-child",
    turnIndex: 1,
    stepIndex: 0,
    kind: "tool",
    name: "Agent",
    target: "Explore",
    argsText: '{"subagent_type":"Explore","prompt":"look around"}',
    output: "Agent ID: ag-1",
  };

  return (
    <GallerySection title="PiTrajectoryInspector">
      <VariantRow>
        <Variant caption="error tool step — Summary/Payload/Result tabs; Schema shows the honest unavailable state">
          <div className="h-96 w-96 overflow-hidden rounded-md border border-separator">
            {errorStep ? (
              <PiTrajectoryInspector
                step={errorStep}
                tab={tab}
                turn={trajectoryTurns[1]}
                onClose={() => {}}
                onTabChange={setTab}
              />
            ) : null}
          </div>
        </Variant>
        <Variant caption="tool step with a resolved Schema (Gateway capability)">
          <div className="h-96 w-96 overflow-hidden rounded-md border border-separator">
            <PiTrajectoryInspector
              schema={{
                description: "Run a shell command inside the execution checkout.",
                parameters: {
                  type: "object",
                  properties: { command: { type: "string" } },
                  required: ["command"],
                },
              }}
              step={trajectoryTurns[1].steps[1]}
              tab="Schema"
              turn={trajectoryTurns[1]}
              onClose={() => {}}
              onTabChange={() => {}}
            />
          </div>
        </Variant>
      </VariantRow>
      <VariantRow>
        <Variant caption="Agent step — Open child session enabled when the child JSONL is indexed">
          <div className="h-96 w-96 overflow-hidden rounded-md border border-separator">
            <PiTrajectoryInspector
              childSession={{ id: "child-1", isAvailable: true }}
              step={agentStep}
              tab="Summary"
              turn={trajectoryTurns[1]}
              onClose={() => {}}
              onOpenChildSession={() => {}}
              onTabChange={() => {}}
            />
          </div>
        </Variant>
        <Variant caption="Agent step — Open child session disabled when the child JSONL is missing">
          <div className="h-96 w-96 overflow-hidden rounded-md border border-separator">
            <PiTrajectoryInspector
              childSession={{ id: "child-missing", isAvailable: false }}
              step={agentStep}
              tab="Summary"
              turn={trajectoryTurns[1]}
              onClose={() => {}}
              onTabChange={() => {}}
            />
          </div>
        </Variant>
      </VariantRow>
      <VariantRow>
        <Variant caption="Agent step — Send/Stop while the child is running">
          <div className="h-96 w-96 overflow-hidden rounded-md border border-separator">
            <PiTrajectoryInspector
              childRecord={{
                childSessionId: "child-1",
                parentSessionId: "parent",
                ownerToolCallId: "call-agent",
                state: "started",
                source: "tintinweb",
                createdAt: "2026-09-15T12:00:00.000Z",
                updatedAt: "2026-09-15T12:00:00.000Z",
                capabilities: { send: true, stop: true },
                sourceAgentId: "ag-1",
              }}
              childSession={{ id: "child-1", isAvailable: true }}
              step={agentStep}
              tab="Summary"
              turn={trajectoryTurns[1]}
              onClose={() => {}}
              onOpenChildSession={() => {}}
              onSendToChild={() => {}}
              onStopChild={() => {}}
              onTabChange={() => {}}
            />
          </div>
        </Variant>
        <Variant caption="codemode step — Nested calls list with omitted args, an error, and a partial record">
          <div className="h-96 w-96 overflow-hidden rounded-md border border-separator">
            <PiTrajectoryInspector
              step={{
                id: "codemode-nested",
                turnIndex: 1,
                stepIndex: 0,
                kind: "tool",
                name: "codemode",
                toolCallId: "call-1",
                durationMs: 860,
                nestedCalls: {
                  complete: false,
                  calls: [
                    {
                      id: "call-1/1",
                      name: "mcp__probe__echo",
                      argsText: JSON.stringify({ text: "hi" }, null, 2),
                      status: "ok",
                      durationMs: 42,
                    },
                    {
                      id: "call-1/2",
                      name: "mcp__probe__fetch",
                      argumentsBytes: 512,
                      status: "unfinished",
                      durationMs: 7,
                    },
                    {
                      id: "call-1/3",
                      name: "bash",
                      argsText: JSON.stringify({ command: "exit 1" }, null, 2),
                      status: "error",
                      durationMs: 120,
                      error: "exit status 1",
                    },
                  ],
                },
              }}
              tab="Summary"
              turn={trajectoryTurns[1]}
              onClose={() => {}}
              onTabChange={() => {}}
            />
          </div>
        </Variant>
        <Variant caption="Agent step — Send on a settled child (stop hidden)">
          <div className="h-96 w-96 overflow-hidden rounded-md border border-separator">
            <PiTrajectoryInspector
              childRecord={{
                childSessionId: "child-1",
                parentSessionId: "parent",
                ownerToolCallId: "call-agent",
                state: "completed",
                source: "tintinweb",
                createdAt: "2026-09-15T12:00:00.000Z",
                updatedAt: "2026-09-15T12:01:00.000Z",
                capabilities: { send: true, stop: true },
                sourceAgentId: "ag-1",
              }}
              childSession={{ id: "child-1", isAvailable: true }}
              step={agentStep}
              tab="Summary"
              turn={trajectoryTurns[1]}
              onClose={() => {}}
              onOpenChildSession={() => {}}
              onSendToChild={() => {}}
              onTabChange={() => {}}
            />
          </div>
        </Variant>
      </VariantRow>
    </GallerySection>
  );
}

function PaceWordmarkGallery() {
  return (
    <GallerySection title="PaceWordmark">
      <VariantRow>
        <Variant caption="Small · theme foreground">
          <PaceWordmark className="h-5" />
        </Variant>
        <Variant caption="Large · inherited color">
          <PaceWordmark className="h-10 text-muted" />
        </Variant>
      </VariantRow>
    </GallerySection>
  );
}

function DotMatrixGallery() {
  return (
    <GallerySection title="DotMatrix">
      <VariantRow>
        <Variant caption="size-4 (default)">
          <DotMatrix />
        </Variant>
        <Variant caption="size-6, primary">
          <DotMatrix className="size-6 text-primary" />
        </Variant>
        <Variant caption="size-8, danger">
          <DotMatrix className="size-8 text-danger" />
        </Variant>
      </VariantRow>
    </GallerySection>
  );
}

function AnimatedIconsGallery() {
  const icons = [
    ["Trajectory", Icons.AnimatedHistory],
    ["Usage", Icons.AnimatedChartPie],
    ["Packages", Icons.AnimatedPuzzle],
    ["New Chat", Icons.AnimatedNewChat],
    ["Settings", Icons.AnimatedSettings],
    ["Left sidebar", Icons.AnimatedSidebar],
    ["Right sidebar", Icons.AnimatedSidebarRight],
    ["Add", Icons.AnimatedPlus],
    ["More", Icons.AnimatedMoreHorizontal],
    ["Providers", Icons.AnimatedKey],
    ["Models", Icons.AnimatedRobot],
    ["Chats", Icons.AnimatedMessage],
    ["Changelog", Icons.AnimatedFile],
    ["About & Updates", Icons.AnimatedInformationCircle],
  ] as const;

  return (
    <GallerySection title="AnimatedIcons">
      <Text type="supporting">
        Move the mouse onto a control to preview one 800ms cycle. Clicking does not replay it. Keyboard focus, touch, and
        reduced motion stay still.
      </Text>
      <VariantRow>
        <Variant caption="16px · navigation">
          <VStack gap={2}>
            {icons.map(([label, Icon]) => (
              <Button key={label} icon={<Icon size={16} />} label={label} size="sm" variant="ghost" />
            ))}
          </VStack>
        </Variant>
        <Variant caption="24px · enabled / disabled / static">
          <VStack gap={3}>
            {icons.map(([label, Icon]) => (
              <HStack key={label} gap={3} vAlign="center">
                <IconButton icon={<Icon />} label={`${label} animated`} size="sm" variant="ghost" />
                <IconButton icon={<Icon />} isDisabled label={`${label} disabled`} size="sm" variant="ghost" />
                <IconButton icon={<Icon isAnimated={false} />} label={`${label} static`} size="sm" variant="ghost" />
              </HStack>
            ))}
          </VStack>
        </Variant>
      </VariantRow>
    </GallerySection>
  );
}

function IconsGallery() {
  return (
    <GallerySection title="Icons">
      <div className="grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-2">
        {Object.entries(Icons)
          .filter((entry, index, all) => {
            const [name, Icon] = entry;
            if (typeof Icon !== "function") {
              return false;
            }

            // `export const File` can bind to the host File constructor.
            const host = (globalThis as Record<string, unknown>)[name];
            if (Icon === host) {
              return false;
            }

            // Aliases (Terminal = SquareTerminal) would otherwise double-tile.
            return all.findIndex(([, other]) => other === Icon) === index;
          })
          .map(([name, Icon]) => (
            <div
              key={name}
              className="flex flex-col items-center gap-1 rounded-md border border-separator bg-surface p-2"
            >
              <Icon aria-hidden="true" className="size-4" />
              <span className="text-[10px] text-muted">{name}</span>
            </div>
          ))}
      </div>
    </GallerySection>
  );
}

function ChatMessageGallery() {
  return (
    <GallerySection title="ChatMessage">
      <div className="flex max-w-xl flex-col gap-4">
        <Variant caption="User bubble">
          <ChatMessage.User>
            <ChatMessage.Bubble>Explain this trajectory, please.</ChatMessage.Bubble>
          </ChatMessage.User>
        </Variant>
        <Variant caption="Command and file references">
          <ChatMessage.User>
            <ChatMessage.Bubble>
              <UserPromptContent
                text={'/skill:review-pr 请检查 @src/routes/[id].tsx 和 @"docs/设计 notes.md"'}
                commands={[{ kind: "skill", name: "review-pr", invocation: "skill:review-pr" }]}
              />
            </ChatMessage.Bubble>
          </ChatMessage.User>
        </Variant>
        <Variant caption="Expanded Pi skill shown as a token">
          <ChatMessage.User>
            <ChatMessage.Bubble>
              <UserPromptContent text={'<skill name="review-pr" location="/project/.pi/skills/review-pr/SKILL.md">\nSkill instructions stay out of the bubble.\n</skill>\n\n检查 @src/main.ts'} />
            </ChatMessage.Bubble>
          </ChatMessage.User>
        </Variant>
        <Variant caption="streaming, no action bar">
          <ChatMessage.Assistant>
            <ChatMessage.Body>
              <ChatMessage.Content>
                The session spent most of its budget in the planning turn.
              </ChatMessage.Content>
            </ChatMessage.Body>
          </ChatMessage.Assistant>
        </Variant>
        <Variant caption="Assistant with persist actions">
          <ChatMessage.Assistant>
            <ChatMessage.Body>
              <ChatMessage.Content>Actions stay visible after the turn settles.</ChatMessage.Content>
              <ChatMessageActions className="chat-message__actions--persist">
                <ChatMessageActions.Copy aria-label="Copy settled message" />
                <ChatMessageActions.ThumbsUp aria-label="Good response" />
                <ChatMessageActions.ThumbsDown aria-label="Bad response" />
              </ChatMessageActions>
            </ChatMessage.Body>
          </ChatMessage.Assistant>
        </Variant>
      </div>
    </GallerySection>
  );
}

const markdownFixture = [
  "**Bold**, `inline code`, and a [link](https://example.com).",
  "",
  "Wrapped prose with code on every line: pass `--filter` to `bun run` and the " +
    "`packages/backend` build honours `NODE_ENV`; `service.ts` then reads " +
    "`PACE_HOME` before `drivers/terminal.ts` spawns `pi` with `--rpc`.",
  "",
  "| Col A | Col B |",
  "| ----- | ----- |",
  "| 1     | 2     |",
].join("\n");

const headingScaleFixture = [
  "# First-level heading",
  "",
  "Body copy under `#`, for size, weight, and gap.",
  "",
  "## Second-level heading",
  "",
  "Same column, one step down.",
  "",
  "### Third-level heading",
  "",
  "#### Fourth-level heading",
  "",
  "Lower levels stay at body size so they do not shrink below the paragraph.",
].join("\n");

const streamingMarkdownFixture = [
  "### Streaming across syntaxes",
  "",
  "Chunks arrive with **bold**, _italic_, ~~strikethrough~~, `inline code`,",
  "and a [link](https://example.com) mid-sentence.",
  "",
  "1. Ordered steps reveal one by one",
  "2. While the parser keeps earlier blocks stable",
  "",
  "- [x] Task list item, already done",
  "- [ ] Still being typed out",
  "",
  "> A blockquote lands late enough to watch the incremental fade-in.",
  "",
  "```ts",
  "export function greet(name: string) {",
  "  return `hi ${name}`;",
  "}",
  "```",
  "",
  "| Stage | State |",
  "| ----- | ----- |",
  "| parse | incremental |",
  "| paint | fade-in |",
].join("\n");

const STREAM_CHUNK_CHARS = 24;
const STREAM_CHUNK_INTERVAL_MS = 60;

/**
 * Feeds the fixture to ChatStreamMarkdown in timed chunks so the gallery
 * exercises the real incremental-parse path, with a replay control because
 * the initial run is usually over before anyone scrolls here.
 */
function StreamingMarkdownDemo() {
  const [run, setRun] = useState(0);
  const [visibleChars, setVisibleChars] = useState(0);
  const isStreaming = visibleChars < streamingMarkdownFixture.length;

  useEffect(() => {
    setVisibleChars(0);
    const timer = setInterval(() => {
      setVisibleChars((chars) => {
        const next = chars + STREAM_CHUNK_CHARS;
        if (next >= streamingMarkdownFixture.length) {
          clearInterval(timer);
          return streamingMarkdownFixture.length;
        }
        return next;
      });
    }, STREAM_CHUNK_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [run]);

  return (
    <div className="flex min-w-0 flex-col items-start gap-2">
      <Button
        label="Replay"
        size="sm"
        variant="secondary"
        onClick={() => setRun((current) => current + 1)}
      />
      <ChatStreamMarkdown isStreaming={isStreaming}>
        {streamingMarkdownFixture.slice(0, visibleChars)}
      </ChatStreamMarkdown>
    </div>
  );
}

function ChatMarkdownGallery() {
  return (
    <GallerySection title="ChatMarkdown">
      <div className="flex max-w-xl flex-col gap-4">
        <Variant caption="static GFM">
          <ChatMarkdown>{markdownFixture}</ChatMarkdown>
        </Variant>
        <Variant caption="heading scale">
          <ChatMarkdown>{headingScaleFixture}</ChatMarkdown>
        </Variant>
        <Variant caption="streaming (chunked delivery, Astryx incremental fade-in)">
          <StreamingMarkdownDemo />
        </Variant>
        <Variant caption="linkedInlineCode: confirmed files link, look-alikes and fenced code stay plain">
          <ChatMarkdown
            fileLinks
            linkedInlineCode={new Set(["src/session.ts:12", "logs/large.txt"])}
          >
            {[
              "Confirmed `src/session.ts:12` and `logs/large.txt` render as links;",
              "`src/missing.ts` and `console.log` stay plain.",
              "",
              "```",
              "src/session.ts:12",
              "```",
            ].join("\n")}
          </ChatMarkdown>
        </Variant>
      </div>
    </GallerySection>
  );
}

function ChatFileLinkGallery() {
  return (
    <GallerySection title="ChatFileLink">
      <div className="flex max-w-xl flex-col gap-4">
        <Variant caption="label repeats the target → compact basename:line">
          <ChatMarkdown fileLinks>
            {"See [src/entities/session/cot-view.ts:12](src/entities/session/cot-view.ts:12) for the projection."}
          </ChatMarkdown>
        </Variant>
        <Variant caption="#L line form">
          <ChatMarkdown fileLinks>
            {"Setup notes live in [apps/desktop/README.md#L3](apps/desktop/README.md#L3)."}
          </ChatMarkdown>
        </Variant>
        <Variant caption="directory links stay plain links (no chip)">
          <ChatMarkdown fileLinks>
            {"Everything under [docs/design/](docs/design/) applies."}
          </ChatMarkdown>
        </Variant>
        <Variant caption="custom label kept, icon still marks the file">
          <ChatMarkdown fileLinks>
            {"Read [the projection builder](src/entities/session/cot-view.ts) first."}
          </ChatMarkdown>
        </Variant>
        <Variant caption="external link unchanged">
          <ChatMarkdown fileLinks>
            {"Reference: [example.com](https://example.com)."}
          </ChatMarkdown>
        </Variant>
      </div>
    </GallerySection>
  );
}

function ChatCodeBlockGallery() {
  return (
    <GallerySection title="ChatCodeBlock">
      <div className="flex max-w-xl flex-col gap-4">
        <Variant caption="highlighted (typescript)">
          <ChatCodeBlock
            code={'export function greet(name: string) {\n  return `hi ${name}`;\n}'}
            language="typescript"
          />
        </Variant>
        <Variant caption="plaintext fallback">
          <ChatCodeBlock code="plain output, no language" />
        </Variant>
      </div>
    </GallerySection>
  );
}

const toolStates: ToolPartState[] = [
  "input-streaming",
  "input-available",
  "output-available",
  "output-error",
];

function ChatToolGallery() {
  return (
    <GallerySection title="ChatTool">
      <div className="flex max-w-xl flex-col gap-2">
        {toolStates.map((state) => (
          <Variant key={state} caption={`state=${state}`}>
            <ChatTool
              argsText={'{"path":"src/index.ts"}'}
              output={state === "output-error" ? "ENOENT: file not found" : "ok"}
              state={state}
              toolName="read_file"
            />
          </Variant>
        ))}
      </div>
    </GallerySection>
  );
}

function ChatToolGroupGallery() {
  return (
    <GallerySection title="ChatToolGroup">
      <div className="flex max-w-xl flex-col gap-2">
        <Variant caption="single call (inline row with target + duration)">
          <ChatToolGroup
            tools={[
              {
                toolCallId: "g1",
                toolName: "read_file",
                state: "output-available",
                argsText: '{"path":"src/index.ts"}',
                output: "ok",
                durationMs: 45,
              },
            ]}
          />
        </Variant>
        <Variant caption="edit call with line stats (+N -M)">
          <ChatToolGroup
            tools={[
              {
                toolCallId: "g6",
                toolName: "edit",
                state: "output-available",
                argsText: '{"path":"src/app/main.tsx"}',
                output: "edited",
                durationMs: 140,
                diffStat: { additions: 12, deletions: 3 },
              },
            ]}
          />
        </Variant>
        <Variant caption="multiple calls (collapsed into a group summary)">
          <ChatToolGroup
            tools={[
              {
                toolCallId: "g2",
                toolName: "bash",
                state: "output-available",
                argsText: '{"command":"git diff --stat"}',
                output: "3 files changed",
                durationMs: 340,
              },
              {
                toolCallId: "g3",
                toolName: "read_file",
                state: "output-available",
                argsText: '{"path":"src/utils/formatDate.ts"}',
                output: "ok",
                durationMs: 45,
              },
              {
                toolCallId: "g4",
                toolName: "edit",
                state: "output-error",
                argsText: '{"path":"src/utils/formatDate.ts"}',
                output: "patch failed to apply",
              },
              {
                toolCallId: "g5",
                toolName: "shell",
                state: "input-streaming",
                argsText: '{"command":"yarn test"}',
              },
            ]}
          />
        </Variant>
      </div>
    </GallerySection>
  );
}

function PromptInputDemo({
  caption,
  initialValue = "",
  ...promptProps
}: {
  caption: string;
  initialValue?: string;
  status?: "ready" | "submitted" | "streaming" | "error";
  lockInputOnRun?: boolean;
  error?: string;
  accent?: "brand";
  accentFocusRing?: boolean;
}) {
  const [value, setValue] = useState(initialValue);

  return (
    <Variant caption={caption}>
      <div className="w-96">
        <ChatPromptInput
          placeholder="Ask anything"
          value={value}
          onStop={() => {}}
          onSubmit={() => setValue("")}
          onValueChange={setValue}
          {...promptProps}
        />
      </div>
    </Variant>
  );
}

function SuggestionFocusDemo() {
  const inputRef = useRef<ChatPromptInputHandle | null>(null);
  const [value, setValue] = useState("");
  return (
    <Variant caption="suggestion restores input focus">
      <VStack gap={2}>
        <ChatPromptInput inputRef={inputRef} value={value} onValueChange={setValue} onSubmit={() => {}} />
        <Button label="Summarize meeting notes" size="sm" variant="secondary" onClick={() => {
          setValue("Summarize meeting notes");
          inputRef.current?.focus();
        }} />
      </VStack>
    </Variant>
  );
}

function ChatRunFailureGallery() {
  return <GallerySection title="ChatRunFailure">
    <VStack gap={4}>
      <Variant caption="authentication failure with recovery">
        <ChatRunFailure error={'401 {"error":{"message":"Invalid API key"}}'}
          onOpenProviderSettings={() => {}} onRetry={async () => {}}
          modelControl={<ModelSelectorControl controls={modelSelectorControls} isDisabled={false} onChange={() => {}} />} />
      </Variant>
      <Variant caption="historical failure (read only)">
        <ChatRunFailure error="The provider dropped the connection." />
      </Variant>
      <Variant caption="subscription plan does not include the model">
        <ChatRunFailure error={'403 {"error":{"message":"Your subscription plan does not include this model"}}'} />
      </Variant>
      <Variant caption="retry failure (click Retry request)">
        <ChatRunFailure error="429 rate limit exceeded" onRetry={async () => { throw new Error("Runtime disconnected"); }} />
      </Variant>
      <Variant caption="retry in progress (click Retry request)">
        <ChatRunFailure error="503 service unavailable" onRetry={() => new Promise(() => {})} />
      </Variant>
    </VStack>
  </GallerySection>;
}

function ChatContextChangeGallery() {
  return (
    <GallerySection title="ChatContextChange">
      <VStack gap={4}>
        <Variant caption="tools only">
          <ChatContextChange toolsAdded={["write", "edit"]} toolsRemoved={["bash"]} />
        </Variant>
        <Variant caption="sections only">
          <ChatContextChange sectionsChanged={["skills", "cwd"]} />
        </Variant>
        <Variant caption="tools and sections">
          <ChatContextChange
            toolsAdded={["write"]}
            sectionsChanged={["skills"]}
            sectionsRemoved={["cwd"]}
          />
        </Variant>
        <Variant caption="more than four tools on a side">
          <ChatContextChange
            toolsAdded={["read", "write", "edit", "bash", "grep", "find"]}
            toolsRemoved={["old"]}
          />
        </Variant>
      </VStack>
    </GallerySection>
  );
}

/**
 * The footer slot as the composer's Location row uses it: one row of chrome
 * that keeps its height in both the Session Draft and the Live Session.
 */
function PromptInputFooterSlotDemo({
  caption,
  footer,
}: {
  caption: string;
  footer: ReactNode;
}) {
  const [value, setValue] = useState("");

  return (
    <Variant caption={caption}>
      <div className="w-[32rem]">
        <ChatPromptInput
          footer={footer}
          placeholder="Ask anything"
          value={value}
          onSubmit={() => setValue("")}
          onValueChange={setValue}
        />
      </div>
    </Variant>
  );
}

function PromptInputSuggestionsDemo({ width }: { width: "100%" | "60%" }) {
  const [value, setValue] = useState("");
  const [triggers] = useState(() => [
    mergeCommandTrigger({
      fileTrigger: atTrigger(async (query) => [
        "src/features/session-draft/components/nested/directory/with/a/long/path/composer.tsx",
        "src/components/very-long-component-name-for-checking-autocomplete-label-truncation-and-icon-sizing.tsx",
      ].filter((path) => path.includes(query)).map((path) => ({ path, kind: "file" as const }))),
      commands: [
        {
          kind: "skill",
          name: "review-project-architecture-and-module-boundaries-before-changing-shared-components",
          invocation: "skill:review-project-architecture-and-module-boundaries-before-changing-shared-components",
          description: "Review the architecture, module boundaries, public interfaces, and test coverage before changing shared components. Compare the implementation with the original request and document concrete regressions, missing behavior, and opportunities to simplify the design.",
        },
        { kind: "prompt", name: "review", invocation: "review", description: "Review the current changes." },
      ],
      active: true,
      queueMode: false,
    })!,
  ]);

  return (
    <Variant caption={`long suggestions (${width})`}>
      <VStack gap={2} style={{ width }}>
        <Text type="supporting">Type @ to check long names, descriptions, and paths.</Text>
        <ChatPromptInput
          value={value}
          onValueChange={setValue}
          triggers={triggers}
          placeholder="Type @"
          onSubmit={() => setValue("")}
        />
      </VStack>
    </Variant>
  );
}

function PromptInputTokenAlignmentDemo() {
  const [value, setValue] = useState("/skill:review-pr 你好哈哈 Review this change\n第二行继续输入");
  return (
    <Variant caption="token with mixed-language text">
      <ChatPromptInput
        value={value}
        onValueChange={setValue}
        leadingTokenFor={(text) => leadingCommandMatch(text, [
          { kind: "skill", name: "review-pr", invocation: "skill:review-pr" },
        ])}
        onSubmit={() => setValue("")}
      />
    </Variant>
  );
}

function ChatPromptInputGallery() {
  return (
    <GallerySection title="ChatPromptInput">
      <Text type="supporting">Steady outer-only elevation; no border, inset ring, or hover / focus deepening.</Text>
      <VStack gap={4}>
        <PromptInputTokenAlignmentDemo />
        <PromptInputSuggestionsDemo width="100%" />
        <PromptInputSuggestionsDemo width="60%" />
      </VStack>
      <VariantRow>
        <PromptInputDemo caption="status=ready (empty)" />
        <SuggestionFocusDemo />
        <PromptInputDemo
          caption="status=ready (with text)"
          initialValue="Summarize the last run"
        />
        <PromptInputDemo caption="status=streaming" status="streaming" lockInputOnRun />
        <PromptInputDemo
          caption="status=error"
          error="Runtime rejected the prompt"
          status="error"
        />
        <PromptInputDemo
          caption="accent=brand + accentFocusRing, status=ready (focus the field to see the ring; session-draft empty state only)"
          accent="brand"
          accentFocusRing
        />
        <PromptInputDemo
          caption="accent=brand, status=ready (in-Session: focus leaves the ring off)"
          accent="brand"
        />
        <PromptInputDemo
          caption="accent=brand, status=submitted (flowing ring, Session Creation included)"
          accent="brand"
          lockInputOnRun
          status="submitted"
        />
        <PromptInputFooterSlotDemo
          caption="footer slot — Session Draft Location row (worktree base branch is a GitBranchPicker: picking sets the draft's base, no checkout)"
          footer={
            <span className="flex w-full items-center gap-2">
              <span className="inline-flex h-7 items-center gap-2 px-3 text-sm font-medium text-foreground">
                Git worktree
              </span>
              <span className="inline-flex h-7 items-center gap-1.5 px-2 text-sm font-medium text-muted">
                from main
                <Icons.ChevronDown aria-hidden="true" className="size-4 shrink-0" />
              </span>
              <span className="ml-auto inline-flex shrink-0">
                <ContextUsageMeter usage={null} />
              </span>
            </span>
          }
        />
        <PromptInputFooterSlotDemo
          caption="footer slot — Session Draft Location row, no branch (not a repository or detached HEAD; static)"
          footer={
            <span className="flex w-full items-center gap-2">
              <span className="inline-flex h-7 items-center gap-2 px-3 text-sm font-medium text-foreground">
                Project folder
              </span>
              <span className="inline-flex h-7 items-center gap-1.5 px-2 text-sm font-medium text-muted">
                No branch
              </span>
              <span className="ml-auto inline-flex shrink-0">
                <ContextUsageMeter usage={null} />
              </span>
            </span>
          }
        />
        <PromptInputFooterSlotDemo
          caption="footer slot — the same row inside a Session"
          footer={
            <span className="flex w-full items-center gap-2">
              <span className="inline-flex h-7 items-center gap-2 px-3 text-sm font-medium text-foreground">
                Git worktree
              </span>
              <span className="inline-flex h-7 items-center gap-1.5 px-2 text-sm font-medium text-muted">
                feat/draft-live-handoff
              </span>
              <span className="ml-auto inline-flex shrink-0">
                <ContextUsageMeter
                  usage={{ tokens: 90_000, contextWindow: 200_000, percent: 45 }}
                />
              </span>
            </span>
          }
        />
      </VariantRow>
    </GallerySection>
  );
}

const queuedMessageLongBody =
  "顺便把 usage 页面上那个 KPI 卡片的 loading 骨架也统一一下,现在三个卡片的骨架高度不一致,切换 tab 的时候会跳。另外如果这次改动涉及 chat.css,记得同步更新 /design 页的注册项。";

function ChatQueuedMessageGallery() {
  return (
    <GallerySection title="ChatQueuedMessage">
      <div className="flex max-w-xl flex-col gap-2">
        <Variant caption="pending while a run is active (Steer + Withdraw)">
          <ChatQueuedMessage
            body="Also add a regression test for the reconnect path."
            onSteer={() => {}}
            onWithdraw={() => {}}
          />
        </Variant>
        <Variant caption="pending while idle (no Steer)">
          <ChatQueuedMessage
            body="Also add a regression test for the reconnect path."
            onWithdraw={() => {}}
          />
        </Variant>
        <Variant caption="long body truncates to one line (hover for full text)">
          <ChatQueuedMessage
            body={queuedMessageLongBody}
            onSteer={() => {}}
            onWithdraw={() => {}}
          />
        </Variant>
        <Variant caption="withdrawn">
          <ChatQueuedMessage body="An earlier follow-up." isWithdrawn />
        </Variant>
        <Variant caption="steered">
          <ChatQueuedMessage body="An earlier follow-up." isSteered />
        </Variant>
        <Variant caption="dragging (45% opacity)">
          <ChatQueuedMessage
            body="Also add a regression test for the reconnect path."
            isDragging
            onWithdraw={() => {}}
          />
        </Variant>
        <Variant caption="drop target (top accent line)">
          <ChatQueuedMessage
            body="Also add a regression test for the reconnect path."
            dropTarget="before"
            onWithdraw={() => {}}
          />
        </Variant>
        <Variant caption="drop target (bottom accent line)">
          <ChatQueuedMessage
            body="Also add a regression test for the reconnect path."
            dropTarget="after"
            onWithdraw={() => {}}
          />
        </Variant>
      </div>
    </GallerySection>
  );
}

function ChatPromptSuggestionGallery() {
  return (
    <GallerySection title="ChatPromptSuggestion">
      <VariantRow>
        <Variant caption="pills with end icon">
          <ChatPromptSuggestion>
            <ChatPromptSuggestion.Items>
              <ChatPromptSuggestion.Item onPress={() => {}}>
                Explain the cost spike
              </ChatPromptSuggestion.Item>
              <ChatPromptSuggestion.Item onPress={() => {}}>
                What did the agent read?
              </ChatPromptSuggestion.Item>
            </ChatPromptSuggestion.Items>
          </ChatPromptSuggestion>
        </Variant>
        <Variant caption="showEndIcon=false">
          <ChatPromptSuggestion>
            <ChatPromptSuggestion.Items>
              <ChatPromptSuggestion.Item showEndIcon={false} onPress={() => {}}>
                Plain pill
              </ChatPromptSuggestion.Item>
            </ChatPromptSuggestion.Items>
          </ChatPromptSuggestion>
        </Variant>
      </VariantRow>
    </GallerySection>
  );
}

function ChatChainOfThoughtGallery() {
  return (
    <GallerySection title="ChatChainOfThought">
      <div className="flex max-w-xl flex-col gap-4">
        <Variant caption='phase="thinking" (flat, status line)'>
          <ChatChainOfThought elapsedMs={3_200} phase="thinking">
            <ChatChainOfThought.Steps>
              <ChatChainOfThought.Step>
                <ChatThoughtStep step={liveThought} />
              </ChatChainOfThought.Step>
            </ChatChainOfThought.Steps>
          </ChatChainOfThought>
        </Variant>
        <Variant caption='phase="acting" (flat, status line)'>
          <ChatChainOfThought elapsedMs={26_400} phase="acting">
            <ChatChainOfThought.Steps>
              <ChatChainOfThought.Step>
                <ChatThoughtStep step={settledThought} />
              </ChatChainOfThought.Step>
              <ChatChainOfThought.Step>
                <ChatToolStep step={settledToolBurst} />
              </ChatChainOfThought.Step>
              <ChatChainOfThought.Step>
                <ChatToolStep step={liveToolStep} />
              </ChatChainOfThought.Step>
            </ChatChainOfThought.Steps>
          </ChatChainOfThought>
        </Variant>
        <Variant caption='phase="answering" (heartbeat gone, Interim Output in the list)'>
          <ChatChainOfThought elapsedMs={26_400} phase="answering">
            <ChatChainOfThought.Steps>
              <ChatChainOfThought.Step>
                <ChatThoughtStep step={settledThought} />
              </ChatChainOfThought.Step>
              <ChatChainOfThought.Step>
                <div
                  className="chain-of-thought__interim"
                  data-slot="chat-interim-output"
                >
                  <ChatThoughtMarkdown text="Let me read the ADR before answering." />
                </div>
              </ChatChainOfThought.Step>
              <ChatChainOfThought.Step>
                <ChatToolStep step={settledToolBurst} />
              </ChatChainOfThought.Step>
            </ChatChainOfThought.Steps>
          </ChatChainOfThought>
        </Variant>
        <Variant caption='phase="settled" (folded into the header)'>
          <ChatChainOfThought elapsedMs={16_400} phase="settled">
            <ChatChainOfThought.Steps>
              <ChatChainOfThought.Step>
                <ChatThoughtStep step={settledThought} />
              </ChatChainOfThought.Step>
              <ChatChainOfThought.Step>
                <ChatToolStep step={settledToolBurst} />
              </ChatChainOfThought.Step>
            </ChatChainOfThought.Steps>
          </ChatChainOfThought>
        </Variant>
        <Variant caption='phase="settled", expanded'>
          <ChatChainOfThought defaultOpen elapsedMs={16_400} phase="settled">
            <ChatChainOfThought.Steps>
              <ChatChainOfThought.Step>
                <ChatThoughtStep step={settledThought} />
              </ChatChainOfThought.Step>
              <ChatChainOfThought.Step>
                <ChatToolStep step={settledToolBurst} />
              </ChatChainOfThought.Step>
            </ChatChainOfThought.Steps>
          </ChatChainOfThought>
        </Variant>
        <Variant caption='phase="settled", nothing to disclose'>
          <ChatChainOfThought elapsedMs={2_400} hasSteps={false} phase="settled" />
        </Variant>
        <Variant caption='phase="settled", over a minute'>
          <ChatChainOfThought elapsedMs={75_400} hasSteps={false} phase="settled" />
        </Variant>
        <Variant caption='phase="settled", over an hour'>
          <ChatChainOfThought elapsedMs={3_665_000} hasSteps={false} phase="settled" />
        </Variant>
      </div>
    </GallerySection>
  );
}

const liveThought: ChatThoughtStepItem = {
  kind: "thinking",
  id: "design-thought-live",
  live: true,
  text: "The fork remap never rewrites toolCallId, so the replay projection",
};

const settledThought: ChatThoughtStepItem = {
  kind: "thinking",
  id: "design-thought-settled",
  live: false,
  durationMs: 2400,
  text: "Looking at `remapEntryId` — **toolCallId is never remapped**.",
};

const liveToolStep: ChatToolStepItem = {
  kind: "tools",
  id: "design-tools-live",
  live: true,
  activeToolCallId: "design-live-2",
  tools: [
    {
      toolCallId: "design-live-1",
      toolName: "read",
      state: "output-available",
      durationMs: 180,
      argsText: JSON.stringify({ path: "packages/backend/src/workspace/fork.ts" }),
    },
    { toolCallId: "design-live-2", toolName: "bash", state: "input-available" },
  ],
};

const unnamedToolStep: ChatToolStepItem = {
  kind: "tools",
  id: "design-tools-unnamed",
  live: true,
  activeToolCallId: "design-unnamed-1",
  tools: [{ toolCallId: "design-unnamed-1", state: "input-streaming", argsText: '{"path":"pack' }],
};

const singleToolStep: ChatToolStepItem = {
  kind: "tools",
  id: "design-tools-single",
  live: false,
  tools: [
    {
      toolCallId: "design-single-1",
      toolName: "read",
      state: "output-available",
      durationMs: 320,
      argsText: JSON.stringify({ path: "packages/backend/src/workspace/fork.ts" }),
      output: "part.toolCallId  // never remapped",
    },
  ],
};

const settledToolBurst: ChatToolStepItem = {
  kind: "tools",
  id: "design-tools-burst",
  live: false,
  tools: [
    {
      toolCallId: "design-burst-1",
      toolName: "bash",
      state: "output-available",
      durationMs: 1240,
      argsText: JSON.stringify({ command: "bun vitest run apps/desktop/src/shared/ui/chat" }),
      output: "17 passed",
    },
    {
      toolCallId: "design-burst-2",
      toolName: "bash",
      state: "output-available",
      durationMs: 3100,
      argsText: JSON.stringify({ command: "bun run typecheck" }),
    },
    {
      toolCallId: "design-burst-3",
      toolName: "edit",
      state: "output-available",
      durationMs: 90,
      argsText: JSON.stringify({ path: "apps/desktop/src/shared/ui/chat/chat.css" }),
    },
    {
      toolCallId: "design-burst-4",
      toolName: "edit",
      state: "output-available",
      durationMs: 120,
      argsText: JSON.stringify({ path: "apps/desktop/src/shared/ui/chat/chat-tool-step.tsx" }),
    },
    {
      toolCallId: "design-burst-5",
      toolName: "edit",
      state: "output-available",
      durationMs: 110,
      argsText: JSON.stringify({ path: "apps/desktop/src/shared/ui/chat/chat-thought-step.tsx" }),
    },
  ],
};

const settledEditBurst: ChatToolStepItem = {
  kind: "tools",
  id: "design-tools-edit-burst",
  live: false,
  tools: [
    {
      toolCallId: "design-edit-1",
      toolName: "edit",
      state: "output-available",
      durationMs: 140,
      argsText: JSON.stringify({ path: "apps/desktop/src/app/main.tsx" }),
      diffStat: { additions: 12, deletions: 3 },
    },
    {
      toolCallId: "design-edit-2",
      toolName: "edit",
      state: "output-available",
      durationMs: 90,
      argsText: JSON.stringify({ path: "apps/desktop/src/app/styles.css" }),
      diffStat: { additions: 6, deletions: 1 },
    },
    {
      toolCallId: "design-edit-3",
      toolName: "read",
      state: "output-available",
      durationMs: 40,
      argsText: JSON.stringify({ path: "apps/desktop/src/app/main.tsx" }),
    },
  ],
};

const mixedKindToolStep: ChatToolStepItem = {
  kind: "tools",
  id: "design-tools-mixed",
  live: false,
  tools: [
    {
      toolCallId: "design-mixed-1",
      toolName: "bash",
      state: "output-available",
      durationMs: 420,
      argsText: JSON.stringify({ command: "pwd && rg --files -g 'AGENTS.md'" }),
      output: "ok",
    },
    {
      toolCallId: "design-mixed-2",
      toolName: "read",
      state: "output-available",
      durationMs: 80,
      argsText: JSON.stringify({ path: "AGENTS.md" }),
    },
    {
      toolCallId: "design-mixed-3",
      toolName: "web_search",
      state: "output-available",
      durationMs: 1100,
      argsText: JSON.stringify({ query: "site.matharena.ai Kimi K3" }),
    },
  ],
};

const failedToolStep: ChatToolStepItem = {
  kind: "tools",
  id: "design-tools-failed",
  live: false,
  tools: [
    {
      toolCallId: "design-failed-1",
      toolName: "grep",
      state: "output-available",
      durationMs: 40,
      argsText: JSON.stringify({ pattern: "remapToolCallId" }),
    },
    {
      toolCallId: "design-failed-2",
      toolName: "bash",
      state: "output-error",
      durationMs: 210,
      argsText: JSON.stringify({ command: "bun run typecheck" }),
      output: "error TS2339: Property 'toolCallId' does not exist",
    },
  ],
};

const settledCodemodeStep: ChatToolStepItem = {
  kind: "tools",
  id: "design-tools-codemode",
  live: false,
  tools: [
    {
      toolCallId: "design-codemode-1",
      toolName: "codemode",
      state: "output-available",
      durationMs: 860,
      // cot-view unwraps {"code": ...} into the script before it lands here.
      argsText: 'const r = await tools.mcp__probe__echo({ text: "hi" });\nreturn r.content[0].text;',
      output: "ECHO:hi",
      children: [
        {
          toolCallId: "design-codemode-1/1",
          toolName: "mcp__probe__echo",
          state: "output-available",
          durationMs: 42,
          argsText: JSON.stringify({ text: "hi" }),
          output: "ECHO:hi",
        },
        {
          toolCallId: "design-codemode-1/2",
          toolName: "bash",
          state: "output-error",
          durationMs: 120,
          argsText: JSON.stringify({ command: "exit 1" }),
          output: "exit status 1",
        },
      ],
    },
  ],
};

const liveCodemodeStep: ChatToolStepItem = {
  kind: "tools",
  id: "design-tools-codemode-live",
  live: true,
  activeToolCallId: "design-codemode-live-1",
  tools: [
    {
      toolCallId: "design-codemode-live-1",
      toolName: "codemode",
      state: "input-available",
      argsText: 'const r = await tools.mcp__probe__echo({ text: "hi" });\nreturn r.content[0].text;',
      children: [
        {
          toolCallId: "design-codemode-live-1/1",
          toolName: "mcp__probe__echo",
          state: "input-available",
          argsText: JSON.stringify({ text: "hi" }),
        },
      ],
    },
  ],
};

function ChatPixelLoaderGallery() {
  return (
    <GallerySection title="ChatPixelLoader">
      <VariantRow>
        <Variant caption="settled — failed run">
          <ChatChainOfThought elapsedMs={1_400} hasSteps={false} phase="settled" outcome="failed" />
        </Variant>
        <Variant caption="periodMs=860 (default)">
          <span className="text-lg text-muted">
            <ChatPixelLoader />
          </span>
        </Variant>
        <Variant caption="periodMs=1600 (slowed)">
          <span className="text-lg text-muted">
            <ChatPixelLoader periodMs={1600} />
          </span>
        </Variant>
        <Variant caption="reduced motion: cells hold at rest (OS setting)">
          <span className="text-lg text-muted">
            <ChatPixelLoader />
          </span>
        </Variant>
      </VariantRow>
    </GallerySection>
  );
}

const PAGER_PAGES = ["Running read…", "Running bash…", "Ran a command, read a file"];

function ChatInlinePagerGallery() {
  const [page, setPage] = useState(0);

  return (
    <GallerySection title="ChatInlinePager">
      <VariantRow>
        <Variant caption="flips on demand, 700ms minimum dwell">
          <span className="inline-flex items-center gap-3 text-muted">
            <ChatInlinePager pageKey={`design-page-${page}`}>
              {PAGER_PAGES[page % PAGER_PAGES.length]}
            </ChatInlinePager>
            <Button
              label="Flip"
              size="sm"
              variant="secondary"
              onClick={() => setPage((current) => current + 1)}
            />
          </span>
        </Variant>
        <Variant caption="reduced motion: pages swap without a flip (OS setting)">
          <span className="text-muted">
            <ChatInlinePager pageKey="design-static">Ran a command, read a file</ChatInlinePager>
          </span>
        </Variant>
      </VariantRow>
    </GallerySection>
  );
}

function ChatThoughtStepGallery() {
  return (
    <GallerySection title="ChatThoughtStep">
      <div className="flex max-w-xl flex-col gap-3">
        <Variant caption="live">
          <ChatThoughtStep step={liveThought} />
        </Variant>
        <Variant caption="settled, with a body">
          <ChatThoughtStep step={settledThought} />
        </Variant>
        <Variant caption="settled, no body">
          <ChatThoughtStep step={{ ...settledThought, id: "design-thought-bare", text: "" }} />
        </Variant>
        <Variant caption="settled, under a second">
          <ChatThoughtStep
            step={{
              ...settledThought,
              id: "design-thought-brief",
              durationMs: 400,
              text: "",
            }}
          />
        </Variant>
        <Variant caption="settled, duration never measured">
          <ChatThoughtStep
            step={{
              kind: "thinking",
              id: "design-thought-unmeasured",
              live: false,
              text: "",
            }}
          />
        </Variant>
      </div>
    </GallerySection>
  );
}

function ChatToolKindIconGallery() {
  return (
    <GallerySection title="ChatToolKindIcon">
      <VariantRow>
        {(["shell", "search", "web", "file", "edit", "tool"] as const).map((kind: ToolKind) => (
          <Variant key={kind} caption={kind}>
            <ChatToolKindIcon kind={kind} />
          </Variant>
        ))}
      </VariantRow>
    </GallerySection>
  );
}

function ChatToolStepGallery() {
  return (
    <GallerySection title="ChatToolStep">
      <div className="flex max-w-xl flex-col gap-3">
        <Variant caption="live, call named">
          <ChatToolStep step={liveToolStep} />
        </Variant>
        <Variant caption="live, name not known yet">
          <ChatToolStep step={unnamedToolStep} />
        </Variant>
        <Variant caption="settled, one call">
          <ChatToolStep step={singleToolStep} />
        </Variant>
        <Variant caption="settled, a burst">
          <ChatToolStep step={settledToolBurst} />
        </Variant>
        <Variant caption="settled, edit burst with line stats">
          <ChatToolStep step={settledEditBurst} />
        </Variant>
        <Variant caption="settled, with a failure">
          <ChatToolStep step={failedToolStep} />
        </Variant>
        <Variant caption="settled, failed long command">
          <ChatToolStep
            data-testid="tool-step-failed-long-command"
            step={{
              kind: "tools",
              id: "design-tools-failed-long-command",
              live: false,
              tools: [{
                toolCallId: "design-failed-long-command",
                toolName: "bash",
                state: "output-error",
                durationMs: 2400,
                argsText: JSON.stringify({
                  command: "cd /Users/void/code/opensource/PiGUI && gh pr checks 297 && gh pr view 297 --json mergeable,mergeStateStatus,isDraft",
                }),
                output: "no checks reported on the branch",
              }],
            }}
          />
        </Variant>
        <Variant caption="settled, mixed kinds">
          <ChatToolStep step={mixedKindToolStep} />
        </Variant>
        <Variant caption="settled, codemode with nested calls (MCP ok + bash failed)">
          <ChatToolStep step={settledCodemodeStep} />
        </Variant>
        <Variant caption="live, codemode running a nested MCP call">
          <ChatToolStep step={liveCodemodeStep} />
        </Variant>
      </div>
    </GallerySection>
  );
}

function ChatStatusLineGallery() {
  return (
    <GallerySection title="ChatStatusLine">
      <div className="flex max-w-xl flex-col gap-3">
        <Variant caption='phase="thinking"'>
          <ChatStatusLine elapsedMs={8200} phase="thinking" />
        </Variant>
        <Variant caption='phase="acting"'>
          <ChatStatusLine elapsedMs={26_400} phase="acting" />
        </Variant>
        <Variant caption="no anchor yet (retry gap)">
          <ChatStatusLine phase="thinking" />
        </Variant>
        <Variant caption="reduced motion: shimmer and heartbeat hold still (OS setting)">
          <ChatStatusLine elapsedMs={62_100} phase="acting" />
        </Variant>
      </div>
    </GallerySection>
  );
}

function ChatThoughtMarkdownGallery() {
  return (
    <GallerySection title="ChatThoughtMarkdown">
      <div className="flex max-w-xl flex-col gap-3">
        <Variant caption="inline emphasis and code">
          <p className="text-muted">
            <ChatThoughtMarkdown text="Looking at `remapEntryId` — **toolCallId is never remapped**." />
          </p>
        </Variant>
        <Variant caption="unclosed marker hidden">
          <p className="text-muted">
            <ChatThoughtMarkdown text="Decision: confirm by reading **" />
          </p>
        </Variant>
        <Variant caption="unwrap whole-line emphasis">
          <p className="text-muted">
            <ChatThoughtMarkdown unwrapLines text="**The failing assertion is in the test.**" />
          </p>
        </Variant>
      </div>
    </GallerySection>
  );
}

const railParts: ChainOfThoughtRailPart[] = [
  {
    kind: "thinking",
    id: "rail-t1",
    durationMs: 8200,
    text: "The failing assertion says the replay projection dropped the tool_call part after a fork — reading the projection code first.",
  },
  {
    kind: "tool",
    id: "rail-c1",
    tool: {
      toolName: "Read",
      toolCallId: "rail-call-1",
      state: "output-available",
      durationMs: 320,
      argsText: JSON.stringify({ path: "packages/backend/src/workspace/fork.ts" }),
      output: "77  remapEntryId(part.piEntryId)\n81  part.toolCallId  // never remapped",
    },
  },
  {
    kind: "tool",
    id: "rail-c2",
    tool: {
      toolName: "Bash",
      toolCallId: "rail-call-2",
      state: "output-error",
      durationMs: 12400,
      argsText: JSON.stringify({ command: "bun test packages/backend/src/workspace" }),
      output: "1 tests failed:\n  ✗ replays forked session [4012ms]",
    },
  },
  {
    kind: "thinking",
    id: "rail-t2",
    durationMs: 2100,
    text: "Root cause confirmed: toolCallId is never remapped on fork. Fixing.",
  },
  {
    kind: "tool",
    id: "rail-c3",
    tool: {
      toolName: "Grep",
      toolCallId: "rail-call-3",
      state: "input-streaming",
      argsText: JSON.stringify({ pattern: "remapToolCallId" }),
    },
  },
];

function ChatChainOfThoughtRailGallery() {
  return (
    <GallerySection title="ChatChainOfThoughtRail">
      <div className="flex max-w-xl flex-col gap-4">
        <Variant caption="expanded, settled — rounds with done/failed tools">
          <ChatChainOfThoughtRail
            defaultOpen
            parts={railParts.slice(0, 4)}
            summary="Thought for 23s · 2 tool calls"
          />
        </Variant>
        <Variant caption="streaming — expanded by default, running tool pulses">
          <ChatChainOfThoughtRail
            isStreaming
            parts={railParts}
            summary="Thinking…"
          />
        </Variant>
        <Variant caption="collapsed, settled">
          <ChatChainOfThoughtRail
            parts={railParts.slice(0, 4)}
            summary="Thought for 23s · 2 tool calls"
          />
        </Variant>
      </div>
    </GallerySection>
  );
}

function ChatConversationGallery() {
  return (
    <GallerySection title="ChatConversation">
      <Variant caption="scrollable log, pinned to bottom">
        <div className="h-48 w-96 overflow-hidden rounded-md border border-separator">
          <ChatConversation aria-label="Demo conversation" className="h-full">
            <ChatConversation.Content>
              {Array.from({ length: 8 }, (_, index) => (
                <p key={index} className="px-3 py-1 text-sm text-foreground">
                  Message {index + 1} — enough copy to overflow the container.
                </p>
              ))}
            </ChatConversation.Content>
          </ChatConversation>
        </div>
      </Variant>
    </GallerySection>
  );
}

function TextShimmerGallery() {
  return (
    <GallerySection title="TextShimmer">
      <Variant caption="loading placeholder text">
        <TextShimmer>Waiting for the runtime…</TextShimmer>
      </Variant>
      <Variant caption="tone=brand — Pi is present (session-draft empty state title only)">
        <span className="text-3xl">
          <TextShimmer tone="brand">Pace</TextShimmer>
        </span>
      </Variant>
    </GallerySection>
  );
}

const modelSelectorControls: RuntimeModelControls = {
  models: [
    {
      provider: "anthropic",
      modelId: "claude-fable-5-thinking",
      name: "Claude Fable 5 Thinking (Extended Context Preview 2026-07)",
      thinkingLevels: ["off", "low", "medium", "high", "xhigh"],
      contextWindow: 1_000_000,
      maxTokens: 64_000,
      input: ["text", "image"],
    },
    {
      provider: "xai",
      modelId: "grok-4",
      name: "Grok 4",
      thinkingLevels: ["off", "medium", "high", "xhigh"],
      contextWindow: 256_000,
      maxTokens: 32_000,
      input: ["text", "image"],
    },
    {
      provider: "xai",
      modelId: "grok-4-fast",
      name: "Grok 4 Fast",
      thinkingLevels: ["off", "medium", "high"],
      contextWindow: 256_000,
      maxTokens: 32_000,
      input: ["text", "image"],
    },
    {
      provider: "moonshot",
      modelId: "kimi-k3",
      name: "Kimi K3",
      thinkingLevels: ["off"],
      contextWindow: 256_000,
      maxTokens: 32_000,
      input: ["text"],
    },
  ],
  selected: {
    provider: "xai",
    modelId: "grok-4",
    thinkingLevel: "high",
  },
};

const galleryThumb =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

const insertMenuCommands: PromptCommand[] = [
  { kind: "skill", name: "review-pr", invocation: "skill:review-pr", description: "Review a pull request for bugs and missing tests." },
  { kind: "skill", name: "write-docs", invocation: "skill:write-docs", description: "Write project documentation." },
  { kind: "prompt", name: "standup", invocation: "standup", description: "Summarize today's commits into a standup note." },
  { kind: "extension", name: "snapshot", invocation: "snapshot", description: "Capture a screenshot of the current page." },
];

const insertMenuLongSkills: PromptCommand[] = Array.from(
  { length: 80 },
  (_, index) => ({
    kind: "skill" as const,
    name: `skill-${String(index + 1).padStart(2, "0")}`,
    invocation: `skill:skill-${String(index + 1).padStart(2, "0")}`,
    description: "Generated gallery entry exercising the menu at its longest realistic length.",
  }),
);

function ComposerInsertMenuGallery() {
  return (
    <GallerySection title="ComposerInsertMenu">
      <VariantRow>
        <Variant caption="files only">
          <ComposerInsertMenu onAttach={() => {}} onPick={() => {}} />
        </Variant>
        <Variant caption="skills, prompts, commands">
          <ComposerInsertMenu
            catalogs={insertCatalogs(insertMenuCommands, { queueMode: false })}
            onAttach={() => {}}
            onPick={() => {}}
          />
        </Variant>
        <Variant caption="80 skills">
          <ComposerInsertMenu
            catalogs={insertCatalogs(insertMenuLongSkills, { queueMode: false })}
            onAttach={() => {}}
            onPick={() => {}}
          />
        </Variant>
        <Variant caption="async file search">
          <ComposerInsertMenu
            catalogs={[
              {
                id: "files",
                label: "Reference file",
                icon: <Icons.FolderClosed />,
                searchLabel: "Search files",
                emptyText: "No matching files",
                search: async (query: string) =>
                  [
                    "src/main.ts",
                    "src/components/button.tsx",
                    "docs/deeply/nested/path/to/a/very/long/file/name.ts",
                  ]
                    .filter((path) => path.includes(query))
                    .map((path) => ({
                      id: path,
                      label: path.slice(path.lastIndexOf("/") + 1),
                      description: path,
                    })),
              },
            ]}
            onAttach={() => {}}
            onPick={() => {}}
          />
        </Variant>
      </VariantRow>
    </GallerySection>
  );
}

function ComposerAttachmentDrawerGallery() {
  return (
    <GallerySection title="ComposerAttachmentDrawer">
      <VariantRow>
        <Variant caption="images and text files">
          <div className="w-96">
            <ChatPromptInput
              drawer={
                <ComposerAttachmentDrawer
                  items={[
                    {
                      id: "img",
                      kind: "image",
                      name: "shot.png",
                      src: galleryThumb,
                    },
                    {
                      id: "txt",
                      kind: "text",
                      name: "notes.md",
                    },
                  ]}
                  onRemove={() => {}}
                />
              }
              hasAttachments
              placeholder="Ask anything"
              value=""
              onSubmit={() => {}}
              onValueChange={() => {}}
            />
          </div>
        </Variant>
        <Variant caption="text files only">
          <div className="w-96">
            <ChatPromptInput
              drawer={
                <ComposerAttachmentDrawer
                  items={[
                    { id: "a", kind: "text", name: "chat-prompt-input.tsx" },
                    { id: "b", kind: "text", name: "very-long-path-name.md" },
                  ]}
                  onRemove={() => {}}
                />
              }
              hasAttachments
              placeholder="Ask anything"
              value=""
              onSubmit={() => {}}
              onValueChange={() => {}}
            />
          </div>
        </Variant>
        <Variant caption="with comment chips — one stale, one area">
          <div className="w-96">
            <ChatPromptInput
              drawer={
                <ComposerAttachmentDrawer
                  comments={[
                    { id: "c1", label: "#1 Check the button radius" },
                    {
                      id: "c2",
                      label: "#2 Footer spacing feels off",
                      warning:
                        "No longer on the page — sent as it was when saved",
                    },
                    { id: "c3", label: "#3 Area · Hero spacing is uneven" },
                  ]}
                  commentsLabel="Browser comments"
                  items={[
                    {
                      id: "img",
                      kind: "image",
                      name: "shot.png",
                      src: galleryThumb,
                    },
                  ]}
                  onRemove={() => {}}
                  onRemoveComment={() => {}}
                />
              }
              hasAttachments
              placeholder="Ask anything"
              value=""
              onSubmit={() => {}}
              onValueChange={() => {}}
            />
          </div>
        </Variant>
        <Variant caption="comments only — no file attachments">
          <div className="w-96">
            <ChatPromptInput
              drawer={
                <ComposerAttachmentDrawer
                  comments={[
                    { id: "c1", label: "#1 Check the button radius" },
                  ]}
                  commentsLabel="Browser comments"
                  items={[]}
                  onRemove={() => {}}
                  onRemoveComment={() => {}}
                />
              }
              hasAttachments
              placeholder="Ask anything"
              value=""
              onSubmit={() => {}}
              onValueChange={() => {}}
            />
          </div>
        </Variant>
      </VariantRow>
    </GallerySection>
  );
}

function ContextUsageMeterGallery() {
  return (
    <GallerySection title="ContextUsageMeter">
      <VariantRow>
        <Variant caption="loading — runtime bound, nothing reported yet">
          <ContextUsageMeter usage={null} />
        </Variant>
        <Variant caption="normal (≤70%)">
          <ContextUsageMeter
            usage={{ tokens: 90_000, contextWindow: 200_000, percent: 45 }}
          />
        </Variant>
        <Variant caption="warning — past Pi's 70% threshold">
          <ContextUsageMeter
            usage={{ tokens: 156_000, contextWindow: 200_000, percent: 78 }}
          />
        </Variant>
        <Variant caption="critical — past 90%, compaction is imminent">
          <ContextUsageMeter
            usage={{ tokens: 188_000, contextWindow: 200_000, percent: 94 }}
          />
        </Variant>
        <Variant caption="tokens null — just compacted, count unknown, never a fake 0">
          <ContextUsageMeter
            usage={{ tokens: null, contextWindow: 200_000, percent: null }}
          />
        </Variant>
        <Variant caption="compacting — says so instead of a share it no longer holds">
          <ContextUsageMeter
            isCompacting
            usage={{ tokens: 188_000, contextWindow: 200_000, percent: 94 }}
          />
        </Variant>
      </VariantRow>
      <VariantRow>
        <Variant caption="on the composer footer line (its production placement)">
          <div className="w-[32rem]">
            <ChatPromptInput
              footer={
                <span className="flex items-center justify-end">
                  <ContextUsageMeter
                    usage={{ tokens: 156_000, contextWindow: 200_000, percent: 78 }}
                  />
                </span>
              }
              placeholder="Ask anything"
              value=""
              onSubmit={() => {}}
              onValueChange={() => {}}
            />
          </div>
        </Variant>
      </VariantRow>
    </GallerySection>
  );
}

function ModelSelectorControlGallery() {
  return (
    <GallerySection title="ModelSelectorControl">
      <VariantRow>
        <Variant caption="default — open for search, flyout, Fast Mode">
          <ModelSelectorControl
            controls={modelSelectorControls}
            isDisabled={false}
            onChange={() => {}}
          />
        </Variant>
        <Variant caption="locked while a run is active">
          <ModelSelectorControl
            controls={modelSelectorControls}
            isDisabled
            onChange={() => {}}
          />
        </Variant>
        <Variant caption="fast variant selected — bolt in the trigger">
          <ModelSelectorControl
            controls={{
              ...modelSelectorControls,
              selected: {
                provider: "xai",
                modelId: "grok-4-fast",
                thinkingLevel: "medium",
              },
            }}
            isDisabled={false}
            onChange={() => {}}
          />
        </Variant>
        <Variant caption="Settings visibility — hidden selection marked, Add Models live">
          <ModelSelectorControl
            controls={modelSelectorControls}
            isDisabled={false}
            visibleModels={[{ provider: "moonshot", modelId: "kimi-k3" }]}
            onChange={() => {}}
            onManageModels={() => {}}
          />
        </Variant>
        <Variant caption="same model on two channels — rows name the channel">
          <ModelSelectorControl
            controls={{
              models: [
                { provider: "openai-codex", modelId: "gpt-5.5", name: "GPT-5.5", thinkingLevels: ["off", "low", "medium", "high"], contextWindow: 400_000 },
                { provider: "openai", modelId: "gpt-5.5", name: "GPT-5.5", thinkingLevels: ["off", "low", "medium", "high"], contextWindow: 400_000 },
                ...modelSelectorControls.models,
              ],
              selected: { provider: "openai-codex", modelId: "gpt-5.5", thinkingLevel: "medium" },
            }}
            isDisabled={false}
            onChange={() => {}}
          />
        </Variant>
      </VariantRow>
    </GallerySection>
  );
}

export const componentExamples: ComponentExample[] = [
  { name: "PaceWordmark", category: "Visual primitives", description: "Separated Pace brand lettering with theme-aware color.", Preview: PaceWordmarkGallery },
  { name: "PiKpi", category: "Data & metrics", description: "At-a-glance metrics, totals, deltas, and missing values.", Preview: PiKpiGallery },
  { name: "PiLineChart", category: "Data & metrics", description: "Single-series trend with crosshair hover, plus the decorative PiSparkline.", Preview: PiLineChartGallery },
  { name: "PiHeatmap", category: "Data & metrics", description: "Row × column grid on one sequential hue; levels come from the caller.", Preview: PiHeatmapGallery },
  { name: "ChatRunFailure", category: "Conversation", description: "Readable failures, provider settings, model changes, and request retries.", Preview: ChatRunFailureGallery },
  { name: "ChatContextChange", category: "Conversation", description: "Centered notice for prompt-section and tool-loadout changes.", Preview: ChatContextChangeGallery },
  { name: "ChatMessage", category: "Conversation", description: "User and assistant messages with attachments and actions.", Preview: ChatMessageGallery },
  { name: "ChatConversation", category: "Conversation", description: "Scrollable conversation history with automatic bottom pinning.", Preview: ChatConversationGallery },
  { name: "ChatMarkdown", category: "Conversation", description: "Rich message content, heading hierarchy, and streaming Markdown.", Preview: ChatMarkdownGallery },
  { name: "ChatFileLink", category: "Conversation", description: "Local file links as compact chips inside chat Markdown.", Preview: ChatFileLinkGallery },
  { name: "ChatCodeBlock", category: "Conversation", description: "Syntax-highlighted code with copy controls.", Preview: ChatCodeBlockGallery },
  { name: "ChatThoughtMarkdown", category: "Conversation", description: "Lightweight inline Markdown for reasoning text.", Preview: ChatThoughtMarkdownGallery },
  { name: "ChatPromptInput", category: "Composer", description: "Message entry across ready, streaming, and error states, with the stable footer slot.", Preview: ChatPromptInputGallery },
  { name: "ChatPromptSuggestion", category: "Composer", description: "Suggested prompts that help start a conversation.", Preview: ChatPromptSuggestionGallery },
  { name: "ChatQueuedMessage", category: "Composer", description: "Pending messages waiting to be sent to the runtime.", Preview: ChatQueuedMessageGallery },
  { name: "ModelSelectorControl", category: "Composer", description: "Choose a model, reasoning level, and fast mode.", Preview: ModelSelectorControlGallery },
  { name: "ComposerInsertMenu", category: "Composer", description: "Add files, commands, skills, and plugins to a prompt.", Preview: ComposerInsertMenuGallery },
  { name: "ComposerAttachmentDrawer", category: "Composer", description: "Review image and text attachments in the composer.", Preview: ComposerAttachmentDrawerGallery },
  { name: "ChatChainOfThought", category: "Reasoning & tools", description: "Run progress with live phases and settled disclosures.", Preview: ChatChainOfThoughtGallery },
  { name: "ChatChainOfThoughtRail", category: "Reasoning & tools", description: "A reasoning timeline with interleaved thoughts and tool calls.", Preview: ChatChainOfThoughtRailGallery },
  { name: "ChatThoughtStep", category: "Reasoning & tools", description: "Individual reasoning steps with live and settled states.", Preview: ChatThoughtStepGallery },
  { name: "ChatToolStep", category: "Reasoning & tools", description: "Tool execution steps, grouped bursts, and failures.", Preview: ChatToolStepGallery },
  { name: "ChatTool", category: "Reasoning & tools", description: "A tool call from input streaming through success or error.", Preview: ChatToolGallery },
  { name: "ChatToolGroup", category: "Reasoning & tools", description: "Single and grouped tool calls with compact summaries.", Preview: ChatToolGroupGallery },
  { name: "ChatStatusLine", category: "Reasoning & tools", description: "Current thinking or acting phase with elapsed time.", Preview: ChatStatusLineGallery },
  { name: "SessionDock", category: "Workspace & trajectory", description: "Switch between changes, files, terminal, and browser surfaces.", Preview: SessionDockGallery },
  { name: "BrowserSurface", category: "Workspace & trajectory", description: "Browser chrome, annotations, snapshots, and unavailable states.", Preview: BrowserSurfaceGallery },
  { name: "TerminalView", category: "Workspace & trajectory", description: "Interactive terminal display with sample shell output.", Preview: TerminalViewGallery },
  { name: "PiTrajectoryLedger", category: "Workspace & trajectory", description: "Run and turn records with execution status and focus.", Preview: PiTrajectoryLedgerGallery },
  { name: "PiTrajectoryStrip", category: "Workspace & trajectory", description: "Trajectory swimlanes with step and duration-based layouts.", Preview: PiTrajectoryStripGallery },
  { name: "PiTrajectoryInspector", category: "Workspace & trajectory", description: "Inspect trajectory summaries, payloads, results, schema, and timing.", Preview: PiTrajectoryInspectorGallery },
  { name: "ContextUsageMeter", category: "Workspace & trajectory", description: "Context token budget, warning thresholds, and compaction.", Preview: ContextUsageMeterGallery },
  { name: "DotMatrix", category: "Visual primitives", description: "Pixel patterns for compact visual indicators.", Preview: DotMatrixGallery },
  { name: "Icons", category: "Visual primitives", description: "The complete icon set, labeled by its exported name.", Preview: IconsGallery },
  { name: "AnimatedIcons", category: "Visual primitives", description: "Sidebar, header, and Settings icon gestures, with disabled and static variants.", Preview: AnimatedIconsGallery },
  { name: "ChatToolKindIcon", category: "Visual primitives", description: "Visual identifiers for shell, search, web, file, and edit tools.", Preview: ChatToolKindIconGallery },
  { name: "ChatPixelLoader", category: "Visual primitives", description: "Animated pixel loading indicator with adjustable speed.", Preview: ChatPixelLoaderGallery },
  { name: "ChatInlinePager", category: "Visual primitives", description: "Inline status text that flips between pages.", Preview: ChatInlinePagerGallery },
  { name: "TextShimmer", category: "Visual primitives", description: "Subtle animated text for pending runtime activity.", Preview: TextShimmerGallery },
];

export function DesignComponentPreview({ entry }: { entry: ComponentExample }) {
  return (
    <GalleryErrorBoundary key={entry.name} name={entry.name}>
      <entry.Preview />
    </GalleryErrorBoundary>
  );
}

// Keep error isolation per example, including after switching away and back.
const catalogEntries = componentExamples.map((entry) => ({
  ...entry,
  Preview: () => <DesignComponentPreview entry={entry} />,
}));

export function DesignComponentsLayer() {
  return <DesignComponentBrowser entries={catalogEntries} />;
}
