/**
 * Renderer-wide Chinese translation bridge.
 *
 * Pace's UI is built from literal English strings in ~80 components. Settings
 * uses `t()` directly; for the rest, this bridge rewrites *rendered* text nodes
 * and a handful of accessibility attributes while 简体中文 is selected. Keeping
 * the translation at the DOM boundary means no component or test needs to know
 * about it: with the default English language nothing is touched at all, so the
 * existing English-label assertions keep working.
 *
 * The catalog is keyed by exact English source text (`zhCN` in i18n.ts), so an
 * untranslated string stays in English rather than showing a raw key. React may
 * replace a text node on re-render; the MutationObserver re-applies the change.
 */

import { useEffect } from "react";
import { zhCN, useLanguage, type Language } from "@/shared/i18n";

const TRANSLATED_ATTRIBUTES = [
  "aria-label",
  "aria-description",
  "aria-placeholder",
  "title",
  "placeholder",
  "alt",
] as const;

const SKIP_TAGS = new Set([
  "SCRIPT",
  "STYLE",
  "NOSCRIPT",
  "TEXTAREA",
  "OPTION",
  "CODE",
  "PRE",
]);

interface PatternRule {
  regex: RegExp;
  names: string[];
  template: string;
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Compile catalog entries containing `{placeholders}` into anchored patterns.
 * This covers labels composed at runtime, e.g. `aria-label={`Collapse ${title}`}`.
 * Longer / more specific patterns win over short catch-alls.
 */
function compilePatterns(): PatternRule[] {
  const rules = Object.entries(zhCN)
    .filter(([key]) => key.includes("{"))
    .map(([key, template]) => {
      const names: string[] = [];
      // Split on placeholders, escape the literal chunks, join with captures.
      const chunks = key.split(/(\{\w+\})/g);
      const source = chunks
        .map((chunk) => {
          const placeholder = /^\{(\w+)\}$/.exec(chunk);
          if (placeholder) {
            names.push(placeholder[1]);
            return "(.+?)";
          }
          return escapeRegExp(chunk);
        })
        .join("");
      return {
        regex: new RegExp(`^${source}$`),
        names,
        template,
        length: key.length,
      };
    });
  return rules.sort((a, b) => b.length - a.length);
}

const PATTERNS = compilePatterns();

function fillTemplate(template: string, names: string[], values: string[]) {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const index = names.indexOf(name);
    return index >= 0 ? values[index] : match;
  });
}

/** Exact lookup first, then a placeholder pattern (captures are translated too). */
function lookup(value: string): string | undefined {
  const exact = zhCN[value];
  if (exact !== undefined) return exact;
  for (const { regex, names, template } of PATTERNS) {
    const match = regex.exec(value);
    if (!match) continue;
    const values = names.map((_, index) => {
      const captured = match[index + 1] ?? "";
      return zhCN[captured] ?? captured;
    });
    return fillTemplate(template, names, values);
  }
  return undefined;
}

interface TextEntry {
  node: Text;
  original: string;
}

interface AttrEntry {
  element: Element;
  attribute: string;
  original: string;
}

export interface DomTranslationSession {
  /** Re-scan the document (e.g. after a route change). */
  refresh: () => void;
  /** Restore every translated node/attribute and stop observing. */
  dispose: () => void;
}

function isSkipped(node: Node | null): boolean {
  let current: Node | null = node;
  while (current) {
    if (current.nodeType === 1) {
      const el = current as Element;
      if (SKIP_TAGS.has(el.tagName)) return true;
      if (el.hasAttribute("contenteditable")) return true;
      if (el.hasAttribute("data-pace-no-translate")) return true;
    }
    current = current.parentNode;
  }
  return false;
}

/** Keep surrounding whitespace so flex/icon-adjacent labels keep their spacing. */
function swapText(value: string, language: Language): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const target = language === "zh-CN" ? lookup(trimmed) : undefined;
  if (!target) return undefined;
  const at = value.indexOf(trimmed);
  return value.slice(0, at) + target + value.slice(at + trimmed.length);
}

export function startDomTranslation(
  language: Language,
  root: ParentNode = document.body,
): DomTranslationSession {
  const texts: TextEntry[] = [];
  const attrs: AttrEntry[] = [];
  let applying = false;

  const translateAttributes = (el: Element) => {
    if (language !== "zh-CN" || isSkipped(el)) return;
    for (const attribute of TRANSLATED_ATTRIBUTES) {
      const value = el.getAttribute(attribute);
      if (value === null) continue;
      const original = value.trim();
      const target = lookup(original);
      if (!target || target === value) continue;
      attrs.push({ element: el, attribute, original: value });
      el.setAttribute(attribute, value.replace(original, target));
    }
  };

  const translateNode = (node: Node) => {
    if (node.nodeType === 3) {
      if (language !== "zh-CN" || isSkipped(node)) return;
      const text = node as Text;
      const swapped = swapText(text.nodeValue ?? "", language);
      if (swapped !== undefined && swapped !== text.nodeValue) {
        texts.push({ node: text, original: text.nodeValue ?? "" });
        text.nodeValue = swapped;
      }
      return;
    }
    if (node.nodeType !== 1) return;
    translateAttributes(node as Element);
    const walker = (root.ownerDocument ?? document).createTreeWalker(
      node,
      NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT,
    );
    let child = walker.nextNode();
    while (child) {
      if (child.nodeType === 3) {
        if (language === "zh-CN" && !isSkipped(child)) {
          const text = child as Text;
          const swapped = swapText(text.nodeValue ?? "", language);
          if (swapped !== undefined && swapped !== text.nodeValue) {
            texts.push({ node: text, original: text.nodeValue ?? "" });
            text.nodeValue = swapped;
          }
        }
      } else if (child.nodeType === 1) {
        translateAttributes(child as Element);
      }
      child = walker.nextNode();
    }
  };

  const apply = (target: ParentNode) => {
    if (applying || language !== "zh-CN") return;
    applying = true;
    try {
      const doc = target.ownerDocument ?? (target as unknown as Document);
      const walker = doc.createTreeWalker(
        target,
        NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT,
      );
      // TreeWalker does not visit its own root, so handle elements explicitly.
      if (target.nodeType === 1) translateAttributes(target as Element);
      let node = walker.nextNode();
      while (node) {
        if (node.nodeType === 3) {
          if (!isSkipped(node)) {
            const text = node as Text;
            const swapped = swapText(text.nodeValue ?? "", language);
            if (swapped !== undefined && swapped !== text.nodeValue) {
              texts.push({ node: text, original: text.nodeValue ?? "" });
              text.nodeValue = swapped;
            }
          }
        } else if (node.nodeType === 1) {
          translateAttributes(node as Element);
        }
        node = walker.nextNode();
      }
    } finally {
      applying = false;
    }
  };

  let observer: MutationObserver | undefined;
  if (language === "zh-CN" && typeof MutationObserver !== "undefined") {
    observer = new MutationObserver((mutations) => {
      if (applying) return;
      applying = true;
      try {
        for (const mutation of mutations) {
          if (mutation.type === "characterData") {
            translateNode(mutation.target);
          } else if (mutation.type === "attributes") {
            translateAttributes(mutation.target as Element);
          } else {
            for (const added of mutation.addedNodes) translateNode(added);
          }
        }
      } finally {
        applying = false;
      }
    });
    observer.observe(root, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: [...TRANSLATED_ATTRIBUTES],
    });
    apply(root);
  }

  return {
    refresh: () => apply(root),
    dispose: () => {
      observer?.disconnect();
      applying = true;
      try {
        for (const entry of attrs) {
          if (entry.element.isConnected) {
            entry.element.setAttribute(entry.attribute, entry.original);
          }
        }
        for (const entry of texts) {
          if (entry.node.isConnected || entry.node.parentNode) {
            entry.node.nodeValue = entry.original;
          }
        }
      } finally {
        applying = false;
      }
      attrs.length = 0;
      texts.length = 0;
    },
  };
}

/** Mount once in the app shell; re-creates the session whenever language changes. */
export function useDomTranslation() {
  const language = useLanguage();
  useEffect(() => {
    const session = startDomTranslation(language);
    return () => session.dispose();
  }, [language]);
}
