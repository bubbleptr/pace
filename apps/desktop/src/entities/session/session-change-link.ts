import type { SessionChanges } from "@pace/core";
import { readHostPlatform } from "@/shared/host-chrome";

export type SessionChangeLink = { absolutePath: string; line?: number };
export type SessionChangeTarget = { sessionId: string; path: string; line?: number };
export type SessionFileTarget = { sessionId: string; path: string; line?: number };

type LocalPath = { path: string; windows: boolean };

// Renderer code cannot use node:path. Keep roots intact, including UNC shares,
// and use Git's forward-slash representation for the remaining components.
function normalizeAbsolutePath(input: string): LocalPath | null {
  if (input.includes("\0")) return null;
  const windows = /^[A-Za-z]:[\\/]/.test(input) || /^(?:\\\\|\/\/)/.test(input);
  const value = windows ? input.replace(/\\/g, "/") : input;
  let root: string;
  let rest: string;
  if (/^[A-Za-z]:\//.test(value)) {
    root = value.slice(0, 3);
    rest = value.slice(3);
  } else if (value.startsWith("//")) {
    const match = /^\/\/([^/]+)\/([^/]+)(?:\/|$)/.exec(value);
    if (!match || [match[1], match[2]].some((part) => part === "." || part === "..")) return null;
    root = `//${match[1]}/${match[2]}/`;
    rest = value.slice(match[0].length);
  } else if (value.startsWith("/")) {
    root = "/";
    rest = value.slice(1);
  } else {
    return null;
  }
  const parts: string[] = [];
  for (const part of rest.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") parts.pop();
    else parts.push(part);
  }
  const trailingSlash = /(?:\/|\/\.{1,2})$/.test(value) && parts.length > 0 ? "/" : "";
  return { path: root + parts.join("/") + trailingSlash, windows };
}

/** Resolve against the Session cwd, never the renderer's file:// or dev URL. */
export function parseSessionChangeLink(href: string, cwd: string): SessionChangeLink | null {
  const base = normalizeAbsolutePath(cwd);
  if (!base || !href || /^[#?]/.test(href) || href.startsWith("//")) return null;
  try {
    const [rawPath, hash = ""] = href.split("#", 2);
    const suffix = /:(\d+)(?::\d+)?$/.exec(rawPath!);
    const raw = suffix ? rawPath!.slice(0, suffix.index) : rawPath!;
    const scheme = /^[A-Za-z][A-Za-z0-9+.-]*:/.exec(raw)?.[0].toLowerCase();
    const drive = /^[A-Za-z]:[\\/]/.test(raw);
    let path: string;
    if (scheme === "file:" && !drive) {
      if (!/^file:\//i.test(raw) || raw.includes("\\")) return null;
      const url = new URL(raw);
      if (url.hostname || url.search) return null;
      path = decodeURIComponent(url.pathname);
      if (path.startsWith("//")) return null;
      if (base.windows && /^\/[A-Za-z]:[\\/]/.test(path)) path = path.slice(1);
      else if (base.windows && path.includes("\\")) return null;
    } else {
      if (scheme && !drive) return null;
      path = decodeURIComponent(raw);
      // An encoded colon is a filename character, not a scheme or drive.
      // Still reject encoded active schemes and authority-style web links.
      if (/^(?:file|mailto|javascript|data|blob):/i.test(path) ||
          /^[A-Za-z][A-Za-z0-9+.-]*:[\\/]{2}/.test(path)) return null;
    }
    if (!path || path.includes("\0") || raw.includes("?") || (base.windows && path.includes("?"))) return null;
    // Windows treats backslashes as separators; POSIX preserves encoded
    // backslashes as filename characters. Reject raw POSIX backslashes, which
    // URL parsing can otherwise interpret as separators or an authority.
    const unc = base.windows && path.startsWith("\\\\") && raw.startsWith("\\\\");
    if (path.startsWith("//") || (base.windows && path.startsWith("\\") && !unc) || (!base.windows && raw.includes("\\"))) return null;
    const absolute = unc || drive || (scheme === "file:" && /^[A-Za-z]:[\\/]/.test(path)) || path.startsWith("/");
    const resolved = normalizeAbsolutePath(absolute ? path : `${base.path.replace(/\/$/, "")}/${path}`);
    if (!resolved) return null;
    const line = Number(/^L(\d+)(?:-L?\d+)?$/.exec(hash)?.[1] ?? suffix?.[1]);
    return { absolutePath: resolved.path, ...(Number.isSafeInteger(line) && line > 0 ? { line } : {}) };
  } catch {
    return null;
  }
}

function isSafeRelativePath(path: string, windows: boolean): boolean {
  const parts = path.split("/");
  // The backend rejects '..' separated by either character on every platform,
  // even where a backslash is a literal POSIX filename character.
  if (!path || (windows && path.includes("\\")) || path.split(/[\\/]/).includes("..") || parts.some((part) => !part || part === ".")) return false;
  if (windows && parts.some((part) => /[.: ]$|:/.test(part))) return false;
  const ignoreCase = windows || readHostPlatform() === "darwin";
  return !parts.some((part) => (ignoreCase ? part.toLowerCase() : part) === ".git");
}

// Return only strict descendants, with normalized separators and no .git segment.
function relativeFilePath(absolutePath: string, diffRoot: string): { path: string; windows: boolean } | null {
  const root = normalizeAbsolutePath(diffRoot);
  const file = normalizeAbsolutePath(absolutePath);
  if (!root || !file || root.windows !== file.windows || file.path.endsWith("/")) return null;
  const prefix = root.path.endsWith("/") ? root.path : `${root.path}/`;
  const comparableFile = root.windows ? file.path.toLowerCase() : file.path;
  const comparablePrefix = root.windows ? prefix.toLowerCase() : prefix;
  if (!comparableFile.startsWith(comparablePrefix)) return null;
  const path = file.path.slice(prefix.length);
  if (!isSafeRelativePath(path, root.windows)) return null;
  return { path, windows: root.windows };
}

export function findSessionChangeTarget(
  link: SessionChangeLink,
  changes: SessionChanges,
  diffRoot = changes.checkoutRoot,
): SessionChangeTarget | null {
  if (changes.state !== "ready") return null;
  const target = relativeFilePath(link.absolutePath, diffRoot);
  if (!target) return null;
  const compare = (path: string | undefined) => {
    if (!path || !isSafeRelativePath(path, target.windows)) return false;
    return target.windows ? path.toLowerCase() === target.path.toLowerCase() : path === target.path;
  };
  // Prefer the current path over a rename alias.
  const file = changes.files.find((file) => compare(file.path))
    ?? changes.files.find((file) => isSafeRelativePath(file.path, target.windows) && compare(file.previousPath));
  return file ? { sessionId: changes.sessionId, path: file.path, line: link.line } : null;
}

/** Open an unmatched file in Files, strictly within the diff root. */
export function findSessionFileTarget(
  link: SessionChangeLink,
  sessionId: string,
  diffRoot?: string,
): SessionFileTarget | null {
  if (!diffRoot) return null;
  const target = relativeFilePath(link.absolutePath, diffRoot);
  return target ? { sessionId, path: target.path, ...(link.line ? { line: link.line } : {}) } : null;
}
