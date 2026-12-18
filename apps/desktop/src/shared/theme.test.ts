import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, renderHook } from "@testing-library/react";
import {
  appearanceStorageKey,
  colorModeOptions,
  getAppearance,
  resolveColorMode,
  saveAppearance,
  saveColorMode,
  saveTheme,
  themeDefinitions,
  themeOptions,
  useAppearance,
} from "@/shared/theme";

beforeEach(() => {
  window.localStorage.removeItem(appearanceStorageKey);
});

afterEach(() => {
  window.localStorage.removeItem(appearanceStorageKey);
});

describe("appearance preference", () => {
  it("defaults to the neutral theme following the system color mode", () => {
    expect(getAppearance()).toEqual({ theme: "neutral", mode: "system" });
  });

  it("ignores unknown themes, modes and malformed JSON", () => {
    window.localStorage.setItem(appearanceStorageKey, "not json");
    expect(getAppearance()).toEqual({ theme: "neutral", mode: "system" });

    window.localStorage.setItem(
      appearanceStorageKey,
      JSON.stringify({ theme: "solarized", mode: "sepia" }),
    );
    expect(getAppearance()).toEqual({ theme: "neutral", mode: "system" });
  });

  it("persists theme and mode independently", () => {
    saveTheme("one-dark-pro");
    expect(getAppearance()).toEqual({ theme: "one-dark-pro", mode: "system" });
    expect(window.localStorage.getItem(appearanceStorageKey)).toBe(
      JSON.stringify({ theme: "one-dark-pro", mode: "system" }),
    );

    saveColorMode("light");
    expect(getAppearance()).toEqual({ theme: "one-dark-pro", mode: "light" });

    // Invalid values are rejected rather than written to storage.
    saveAppearance({ theme: "unknown" as never, mode: "auto" as never });
    expect(getAppearance()).toEqual({ theme: "neutral", mode: "system" });
  });

  it("keeps a stable snapshot for useSyncExternalStore", () => {
    expect(getAppearance()).toBe(getAppearance());
    saveTheme("dracula");
    expect(getAppearance()).toBe(getAppearance());
  });
});

describe("color palettes", () => {
  it("offers One Dark and One Dark Pro alongside the original theme", () => {
    const ids = themeOptions.map((option) => option.id);
    expect(ids).toContain("neutral");
    expect(ids).toContain("one-dark");
    expect(ids).toContain("one-dark-pro");
    // Every option has three swatches and a definition behind it.
    for (const option of themeOptions) {
      expect(option.swatches).toHaveLength(3);
      expect(themeDefinitions[option.id].name).toBe(option.id);
    }
  });

  it("derives dark palettes from neutral with their own token overrides", () => {
    for (const id of ["one-dark", "one-dark-pro", "dracula", "nord", "github-dark"] as const) {
      const definition = themeDefinitions[id];
      expect(definition.__built).toBeUndefined();
      expect(definition.tokens["--color-background-body"]).toMatch(/^#[0-9a-f]{6}$/i);
      expect(definition.tokens["--color-accent"]).toMatch(/^#[0-9a-f]{6}$/i);
      expect(definition.tokens["--color-syntax-keyword"]).toBeTruthy();
      // The derived theme keeps neutral's typography tokens (extends neutralTheme).
      expect(definition.tokens["--font-size-base"]).toBe(
        themeDefinitions.neutral.tokens["--font-size-base"],
      );
    }
    expect(themeDefinitions["one-dark"].tokens["--color-background-body"]).toBe(
      "#282c34",
    );
    expect(themeDefinitions["one-dark-pro"].tokens["--color-background-body"]).toBe(
      "#1e2229",
    );
  });

  it("pins dark palettes to dark mode while neutral follows the preference", () => {
    expect(resolveColorMode("one-dark", "light")).toBe("dark");
    expect(resolveColorMode("one-dark-pro", "system")).toBe("dark");
    expect(resolveColorMode("neutral", "light")).toBe("light");
    for (const option of colorModeOptions) {
      expect(["system", "light", "dark"]).toContain(option.value);
    }
  });
});

describe("useAppearance", () => {
  it("re-renders subscribers when the theme changes", () => {
    const { result } = renderHook(() => useAppearance());

    expect(result.current.theme).toBe("neutral");
    expect(result.current.effectiveMode).toBe("system");
    expect(result.current.definition.name).toBe("neutral");

    act(() => {
      result.current.setTheme("one-dark");
    });

    expect(result.current.theme).toBe("one-dark");
    expect(result.current.effectiveMode).toBe("dark");
    expect(result.current.definition.name).toBe("one-dark");

    act(() => {
      result.current.setMode("light");
    });

    // Dark palettes stay dark even when a light mode was previously stored.
    expect(result.current.effectiveMode).toBe("dark");

    act(() => {
      result.current.setTheme("neutral");
    });
    expect(result.current.effectiveMode).toBe("light");
  });
});
