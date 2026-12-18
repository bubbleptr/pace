/**
 * Renderer-side language preference.
 *
 * Pace keeps its own UI preferences in localStorage under `pigui.*` keys (see
 * entities/model/visible-models.ts) — Pi's settings.json stays Pi's. The
 * language follows the same channel so switching it never touches the agent
 * configuration.
 *
 * Strings are looked up by their English source text, so an untranslated
 * string keeps rendering in English instead of showing a raw key. That makes
 * coverage incremental: a screen can be translated one string at a time.
 */

import { useCallback, useSyncExternalStore } from "react";
import { settingsZhCN } from "@/shared/i18n-zh";
import { uiZhCN } from "@/shared/i18n-ui-zh";

export type Language = "en" | "zh-CN";

/**
 * The full Chinese catalog, shared by `translate()` and the DOM translation
 * bridge. Settings strings live in i18n-zh.ts; everything else in i18n-ui-zh.ts.
 */
export const zhCN: Record<string, string> = { ...settingsZhCN, ...uiZhCN };

export const languageStorageKey = "pigui.language.v1";

export const languageOptions: ReadonlyArray<{
  value: Language;
  label: string;
  description: string;
}> = [
  { value: "en", label: "English", description: "Interface in English." },
  { value: "zh-CN", label: "简体中文", description: "界面显示为简体中文。" },
];

function getStorage() {
  if (typeof window === "undefined") {
    return null;
  }

  return window.localStorage;
}

function isLanguage(value: unknown): value is Language {
  return value === "en" || value === "zh-CN";
}

export function getLanguage(): Language {
  const raw = getStorage()?.getItem(languageStorageKey);

  return isLanguage(raw) ? raw : "en";
}

/** Keep the DOM `lang` in sync so CSS `:lang()`, screen readers and copy behave. */
export function applyDocumentLanguage(language: Language) {
  if (typeof document === "undefined") {
    return;
  }

  document.documentElement.lang = language;
}

const listeners = new Set<() => void>();

export function saveLanguage(language: Language) {
  getStorage()?.setItem(languageStorageKey, language);
  applyDocumentLanguage(language);
  for (const listener of listeners) listener();
}

function subscribeLanguage(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Follows every save made in the same window — the dialog stays mounted. */
export function useLanguage(): Language {
  return useSyncExternalStore(subscribeLanguage, getLanguage, getLanguage);
}

export type TranslateParams = Record<string, string | number>;

function interpolate(template: string, params?: TranslateParams) {
  if (!params) {
    return template;
  }

  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}

export function translate(
  message: string,
  params?: TranslateParams,
  language: Language = getLanguage(),
): string {
  const template = language === "zh-CN" ? (zhCN[message] ?? message) : message;

  return interpolate(template, params);
}

export function useTranslation() {
  const language = useLanguage();
  const t = useCallback(
    (message: string, params?: TranslateParams) =>
      translate(message, params, language),
    [language],
  );

  return { t, language, setLanguage: saveLanguage };
}
