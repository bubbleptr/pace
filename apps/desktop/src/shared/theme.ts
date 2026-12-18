/**
 * Renderer-side appearance preference: color theme + light/dark mode.
 *
 * Like the language preference, this lives in localStorage under a `pigui.*`
 * key so changing the look never touches Pi's settings.json or agent config.
 *
 * Pace ships one built Astryx theme (`neutral`) and derives the rest from it
 * with `defineTheme({extends: neutralTheme})`. Derived themes are "unbuilt":
 * <Theme> injects their token overrides as `@layer astryx-theme` CSS scoped to
 * `[data-astryx-theme="<id>"]`, which is exactly the selector surface the
 * Pace semantic token bridge in styles.css already reads from.
 */

import { useSyncExternalStore } from "react";
import {
  defineSyntaxTheme,
  defineTheme,
  type DefinedTheme,
  type TokenName,
  type TokenValue,
} from "@astryxdesign/core/theme";
import { neutralTheme } from "@astryxdesign/theme-neutral/built";

export type ThemeId =
  | "neutral"
  | "one-dark"
  | "one-dark-pro"
  | "dracula"
  | "nord"
  | "github-dark";

export type ColorMode = "system" | "light" | "dark";

export type ThemeOption = {
  id: ThemeId;
  /** Brand name of the palette — intentionally not translated. */
  label: string;
  /** English source string, looked up through `t()`. */
  description: string;
  /** Background, surface and accent — used for the picker swatches. */
  swatches: readonly [string, string, string];
  /** A dark palette pins `color-scheme` to dark regardless of the OS. */
  forcedMode?: "dark";
};

export const themeOptions: ReadonlyArray<ThemeOption> = [
  {
    id: "neutral",
    label: "Neutral",
    description: "Pace's original restrained grayscale look.",
    swatches: ["#1b1b1b", "#262626", "#ebebeb"],
  },
  {
    id: "one-dark",
    label: "One Dark",
    description: "Atom's classic blue-gray palette with soft syntax colors.",
    swatches: ["#282c34", "#21252b", "#61afef"],
    forcedMode: "dark",
  },
  {
    id: "one-dark-pro",
    label: "One Dark Pro",
    description: "A cooler, higher-contrast take on One Dark from VS Code.",
    swatches: ["#1e2229", "#282c34", "#528bff"],
    forcedMode: "dark",
  },
  {
    id: "dracula",
    label: "Dracula",
    description: "Vivid purple, pink and cyan on a deep violet-gray base.",
    swatches: ["#282a36", "#343746", "#bd93f9"],
    forcedMode: "dark",
  },
  {
    id: "nord",
    label: "Nord",
    description: "Muted arctic blues with a calm, low-contrast accent.",
    swatches: ["#2e3440", "#3b4252", "#88c0d0"],
    forcedMode: "dark",
  },
  {
    id: "github-dark",
    label: "GitHub Dark",
    description: "GitHub's near-black surfaces and bright blue links.",
    swatches: ["#0d1117", "#161b22", "#58a6ff"],
    forcedMode: "dark",
  },
];

export const colorModeOptions: ReadonlyArray<{
  value: ColorMode;
  label: string;
  description: string;
}> = [
  { value: "system", label: "Follow system", description: "Follow the operating system." },
  { value: "light", label: "Light mode", description: "Always use light surfaces." },
  { value: "dark", label: "Dark mode", description: "Always use dark surfaces." },
];

type SyntaxPalette = {
  keyword: string;
  string: string;
  comment: string;
  number: string;
  function: string;
  type: string;
  variable: string;
  operator: string;
  constant: string;
  tag: string;
  attribute: string;
  property: string;
  punctuation: string;
  background: string;
};

type Palette = {
  body: string;
  surface: string;
  card: string;
  popover: string;
  muted: string;
  border: string;
  borderEmphasized: string;
  text: string;
  textSecondary: string;
  textDisabled: string;
  accent: string;
  accentMuted: string;
  onAccent: string;
  success: string;
  error: string;
  warning: string;
  overlayHover: string;
  skeleton: string;
  neutral: string;
  syntax: SyntaxPalette;
};

const oneDarkSyntax: SyntaxPalette = {
  keyword: "#c678dd",
  string: "#98c379",
  comment: "#7f848e",
  number: "#d19a66",
  function: "#61afef",
  type: "#e5c07b",
  variable: "#e06c75",
  operator: "#56b6c2",
  constant: "#d19a66",
  tag: "#e06c75",
  attribute: "#e5c07b",
  property: "#56b6c2",
  punctuation: "#abb2bf",
  background: "#282c34",
};

const palettes: Record<Exclude<ThemeId, "neutral">, Palette> = {
  "one-dark": {
    body: "#282c34",
    surface: "#21252b",
    card: "#2c313c",
    popover: "#2c313c",
    muted: "#333842",
    border: "#3b4048",
    borderEmphasized: "#545a63",
    text: "#abb2bf",
    textSecondary: "#8b93a3",
    textDisabled: "#5c6370",
    accent: "#61afef",
    accentMuted: "#34465c",
    onAccent: "#1e2229",
    success: "#98c379",
    error: "#e06c75",
    warning: "#e5c07b",
    overlayHover: "#ffffff0f",
    skeleton: "#3b4048",
    neutral: "#ffffff14",
    syntax: oneDarkSyntax,
  },
  "one-dark-pro": {
    body: "#1e2229",
    surface: "#282c34",
    card: "#252a33",
    popover: "#252a33",
    muted: "#2e333d",
    border: "#3a404c",
    borderEmphasized: "#5a6170",
    text: "#d7dae0",
    textSecondary: "#9aa3b2",
    textDisabled: "#636b7a",
    accent: "#528bff",
    accentMuted: "#2b4066",
    onAccent: "#10141a",
    success: "#98c379",
    error: "#e06c75",
    warning: "#d19a66",
    overlayHover: "#ffffff12",
    skeleton: "#3a404c",
    neutral: "#ffffff14",
    syntax: {
      ...oneDarkSyntax,
      comment: "#7f848e",
      function: "#61afef",
      type: "#56b6c2",
      variable: "#e06c75",
      punctuation: "#d7dae0",
      background: "#1e2229",
    },
  },
  dracula: {
    body: "#282a36",
    surface: "#21222c",
    card: "#343746",
    popover: "#343746",
    muted: "#3a3d4d",
    border: "#44475a",
    borderEmphasized: "#6272a4",
    text: "#f8f8f2",
    textSecondary: "#a6a9bd",
    textDisabled: "#6b6f87",
    accent: "#bd93f9",
    accentMuted: "#443a5c",
    onAccent: "#21222c",
    success: "#50fa7b",
    error: "#ff5555",
    warning: "#ffb86c",
    overlayHover: "#ffffff12",
    skeleton: "#44475a",
    neutral: "#ffffff14",
    syntax: {
      keyword: "#ff79c6",
      string: "#f1fa8c",
      comment: "#6272a4",
      number: "#bd93f9",
      function: "#50fa7b",
      type: "#8be9fd",
      variable: "#f8f8f2",
      operator: "#ff79c6",
      constant: "#bd93f9",
      tag: "#ff79c6",
      attribute: "#50fa7b",
      property: "#8be9fd",
      punctuation: "#f8f8f2",
      background: "#282a36",
    },
  },
  nord: {
    body: "#2e3440",
    surface: "#3b4252",
    card: "#434c5e",
    popover: "#434c5e",
    muted: "#3f4757",
    border: "#4c566a",
    borderEmphasized: "#68738c",
    text: "#eceff4",
    textSecondary: "#d8dee9",
    textDisabled: "#7b88a1",
    accent: "#88c0d0",
    accentMuted: "#3f5a66",
    onAccent: "#2e3440",
    success: "#a3be8c",
    error: "#bf616a",
    warning: "#ebcb8b",
    overlayHover: "#ffffff0f",
    skeleton: "#4c566a",
    neutral: "#ffffff14",
    syntax: {
      keyword: "#81a1c1",
      string: "#a3be8c",
      comment: "#616e88",
      number: "#b48ead",
      function: "#88c0d0",
      type: "#8fbcbb",
      variable: "#eceff4",
      operator: "#81a1c1",
      constant: "#b48ead",
      tag: "#81a1c1",
      attribute: "#ebcb8b",
      property: "#8fbcbb",
      punctuation: "#d8dee9",
      background: "#2e3440",
    },
  },
  "github-dark": {
    body: "#0d1117",
    surface: "#161b22",
    card: "#21262d",
    popover: "#21262d",
    muted: "#1c2128",
    border: "#30363d",
    borderEmphasized: "#484f58",
    text: "#e6edf3",
    textSecondary: "#8b949e",
    textDisabled: "#6e7681",
    accent: "#58a6ff",
    accentMuted: "#1f3a5f",
    onAccent: "#0d1117",
    success: "#3fb950",
    error: "#f85149",
    warning: "#d29922",
    overlayHover: "#ffffff0d",
    skeleton: "#30363d",
    neutral: "#ffffff14",
    syntax: {
      keyword: "#ff7b72",
      string: "#a5d6ff",
      comment: "#8b949e",
      number: "#79c0ff",
      function: "#d2a8ff",
      type: "#ffa657",
      variable: "#e6edf3",
      operator: "#ff7b72",
      constant: "#79c0ff",
      tag: "#7ee787",
      attribute: "#79c0ff",
      property: "#79c0ff",
      punctuation: "#e6edf3",
      background: "#0d1117",
    },
  },
};

/** Translate a small palette into the Astryx token names Pace reads. */
function paletteTokens(p: Palette): Partial<Record<TokenName, TokenValue>> {
  return {
    "--color-background-body": p.body,
    "--color-background-surface": p.surface,
    "--color-background-card": p.card,
    "--color-background-popover": p.popover,
    "--color-background-muted": p.muted,
    "--color-accent": p.accent,
    "--color-accent-muted": p.accentMuted,
    "--color-on-accent": p.onAccent,
    "--color-text-primary": p.text,
    "--color-text-secondary": p.textSecondary,
    "--color-text-disabled": p.textDisabled,
    "--color-text-accent": p.accent,
    "--color-icon-primary": p.text,
    "--color-icon-secondary": p.textSecondary,
    "--color-icon-disabled": p.textDisabled,
    "--color-icon-accent": p.accent,
    "--color-border": p.border,
    "--color-border-emphasized": p.borderEmphasized,
    "--color-overlay-hover": p.overlayHover,
    "--color-overlay-pressed": "#ffffff1a",
    "--color-neutral": p.neutral,
    "--color-skeleton": p.skeleton,
    "--color-shadow": "#00000066",
    "--color-tint-hover": "white",
    "--color-success": p.success,
    "--color-success-muted": `${p.success}33`,
    "--color-error": p.error,
    "--color-error-muted": `${p.error}33`,
    "--color-warning": p.warning,
    "--color-warning-muted": `${p.warning}33`,
    "--color-on-success": p.onAccent,
    "--color-on-error": p.onAccent,
    "--color-on-warning": p.onAccent,
    "--color-background-inverted": p.text,
  };
}

function derivedTheme(id: Exclude<ThemeId, "neutral">): DefinedTheme {
  const palette = palettes[id];

  return defineTheme({
    name: id,
    extends: neutralTheme,
    tokens: paletteTokens(palette),
    syntax: defineSyntaxTheme({ name: id, tokens: palette.syntax }),
  });
}

export const themeDefinitions: Record<ThemeId, DefinedTheme> = {
  neutral: neutralTheme,
  "one-dark": derivedTheme("one-dark"),
  "one-dark-pro": derivedTheme("one-dark-pro"),
  dracula: derivedTheme("dracula"),
  nord: derivedTheme("nord"),
  "github-dark": derivedTheme("github-dark"),
};

export function themeOption(id: ThemeId): ThemeOption {
  return themeOptions.find((option) => option.id === id) ?? themeOptions[0];
}

/** Dark palettes ignore the OS/mode preference so they never render light. */
export function resolveColorMode(id: ThemeId, mode: ColorMode): ColorMode {
  return themeOption(id).forcedMode ?? mode;
}

export const appearanceStorageKey = "pigui.appearance.v1";

export type Appearance = { theme: ThemeId; mode: ColorMode };

const defaultAppearance: Appearance = { theme: "neutral", mode: "system" };

function getStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  return window.localStorage;
}

function isThemeId(value: unknown): value is ThemeId {
  return themeOptions.some((option) => option.id === value);
}

function isColorMode(value: unknown): value is ColorMode {
  return value === "system" || value === "light" || value === "dark";
}

function parseAppearance(raw: string | null): Appearance {
  if (!raw) return defaultAppearance;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return defaultAppearance;
    const { theme, mode } = parsed as Record<string, unknown>;
    return {
      theme: isThemeId(theme) ? theme : defaultAppearance.theme,
      mode: isColorMode(mode) ? mode : defaultAppearance.mode,
    };
  } catch {
    return defaultAppearance;
  }
}

// useSyncExternalStore compares snapshots with Object.is, so getAppearance()
// must return a stable object. Cache it against the raw storage value instead
// of parsing on every render.
let snapshotRaw: string | null | undefined;
let snapshot: Appearance = defaultAppearance;

export function getAppearance(): Appearance {
  const raw = getStorage()?.getItem(appearanceStorageKey) ?? null;
  if (raw !== snapshotRaw) {
    snapshotRaw = raw;
    snapshot = parseAppearance(raw);
  }
  return snapshot;
}

const listeners = new Set<() => void>();

function notify() {
  // Re-read so a storage event from another window also refreshes the snapshot.
  getAppearance();
  for (const listener of listeners) listener();
}

function writeAppearance(next: Appearance) {
  const value: Appearance = {
    theme: isThemeId(next.theme) ? next.theme : defaultAppearance.theme,
    mode: isColorMode(next.mode) ? next.mode : defaultAppearance.mode,
  };
  getStorage()?.setItem(appearanceStorageKey, JSON.stringify(value));
  notify();
}

export function saveAppearance(next: Appearance) {
  writeAppearance(next);
}

export function saveTheme(theme: ThemeId) {
  if (!isThemeId(theme)) return;
  writeAppearance({ ...getAppearance(), theme });
}

export function saveColorMode(mode: ColorMode) {
  if (!isColorMode(mode)) return;
  writeAppearance({ ...getAppearance(), mode });
}

function subscribeAppearance(listener: () => void) {
  listeners.add(listener);
  if (typeof window !== "undefined" && listeners.size === 1) {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined" && listeners.size === 0) {
      window.removeEventListener("storage", onStorage);
    }
  };
}

function onStorage(event: StorageEvent) {
  if (event.key === appearanceStorageKey || event.key === null) notify();
}

/** Follows every save made in the same window — the app stays mounted. */
export function useAppearance() {
  const appearance = useSyncExternalStore(
    subscribeAppearance,
    getAppearance,
    getAppearance,
  );

  return {
    ...appearance,
    setTheme: saveTheme,
    setMode: saveColorMode,
    definition: themeDefinitions[appearance.theme],
    effectiveMode: resolveColorMode(appearance.theme, appearance.mode),
  };
}
