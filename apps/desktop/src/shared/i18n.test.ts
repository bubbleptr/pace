import { afterEach, describe, expect, it } from "vitest";
import { renderHook, act } from "@testing-library/react";
import {
  getLanguage,
  languageStorageKey,
  saveLanguage,
  translate,
  useTranslation,
} from "@/shared/i18n";

afterEach(() => {
  window.localStorage.removeItem(languageStorageKey);
});

describe("language preference", () => {
  it("defaults to English and ignores an unknown stored value", () => {
    expect(getLanguage()).toBe("en");

    window.localStorage.setItem(languageStorageKey, "fr-FR");
    expect(getLanguage()).toBe("en");
  });

  it("persists the selection and keeps the document lang in sync", () => {
    saveLanguage("zh-CN");

    expect(getLanguage()).toBe("zh-CN");
    expect(window.localStorage.getItem(languageStorageKey)).toBe("zh-CN");
    expect(document.documentElement.lang).toBe("zh-CN");
  });
});

describe("translate", () => {
  it("returns the English source text when the language is English", () => {
    expect(translate("Settings")).toBe("Settings");
    expect(translate("Version {version}", { version: "1.2.3" })).toBe(
      "Version 1.2.3",
    );
  });

  it("translates known strings and fills placeholders", () => {
    expect(translate("Settings", undefined, "zh-CN")).toBe("设置");
    expect(
      translate("Version {version} is available.", { version: "1.2.3" }, "zh-CN"),
    ).toBe("有新版本 1.2.3 可用。");
  });

  it("falls back to English for strings that are not translated yet", () => {
    expect(translate("Some future untranslated label", undefined, "zh-CN")).toBe(
      "Some future untranslated label",
    );
  });

  it("keeps placeholders that have no matching parameter", () => {
    expect(translate("Version {version}", undefined, "zh-CN")).toBe("版本 {version}");
  });
});

describe("useTranslation", () => {
  it("re-renders subscribers when the language changes", () => {
    const { result } = renderHook(() => useTranslation());

    expect(result.current.language).toBe("en");
    expect(result.current.t("Providers")).toBe("Providers");

    act(() => {
      result.current.setLanguage("zh-CN");
    });

    expect(result.current.language).toBe("zh-CN");
    expect(result.current.t("Providers")).toBe("服务商");
  });
});
