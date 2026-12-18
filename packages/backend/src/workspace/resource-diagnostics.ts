import { realpathSync, statSync } from "node:fs";
import { basename, dirname, join, resolve, sep } from "node:path";
import type { ConfigInventory, ResourceInfo } from "@pace/core";
import type { SessionEventJournal } from "../persistence/session-event-journal";
import type { SessionProjectionStore } from "../persistence/session-projection-store";

/** Resolve existing paths; on Windows also resolve ancestors of removed paths. */
function normalizePath(path: string, cache: Map<string, string>): string {
  const cached = cache.get(path);
  if (cached !== undefined) return cached;
  let normalized: string;
  if (process.platform === "win32") {
    normalized = resolveWindowsPath(path);
  } else {
    try {
      normalized = realpathSync(path);
    } catch {
      normalized = path;
    }
  }
  cache.set(path, normalized);
  return normalized;
}

// Resolve the nearest existing ancestor as well, so a removed descendant of a
// junction is compared against the junction's target rather than its lexical parent.
function resolveWindowsPath(path: string): string {
  let current = resolve(path);
  const missing: string[] = [];
  while (true) {
    try {
      return join(realpathSync(current), ...missing);
    } catch {
      const parent = dirname(current);
      if (parent === current) return resolve(path);
      missing.unshift(basename(current));
      current = parent;
    }
  }
}

type FileIdentity = { dev: bigint; ino: bigint };

function matchesWindowsPath(resource: string, path: string, cache: Map<string, FileIdentity | null>): boolean {
  const identity = (candidate: string): FileIdentity | null => {
    if (cache.has(candidate)) return cache.get(candidate) ?? null;
    let value: FileIdentity | null = null;
    try {
      const stat = statSync(candidate, { bigint: true });
      // An unavailable inode cannot safely distinguish case-sensitive entries.
      if (stat.ino !== 0n) value = { dev: stat.dev, ino: stat.ino };
    } catch { /* A removed or inaccessible path has no verifiable identity. */ }
    cache.set(candidate, value);
    return value;
  };
  const sameLocation = (left: string, right: string): boolean => {
    while (true) {
      if (left === right) return true;
      const leftIdentity = identity(left);
      const rightIdentity = identity(right);
      if (leftIdentity && rightIdentity) return leftIdentity.dev === rightIdentity.dev && leftIdentity.ino === rightIdentity.ino;
      // For missing entries, only identical suffixes can be safely compared;
      // the existing ancestor still establishes whether the parents are the same.
      if (leftIdentity || rightIdentity || basename(left) !== basename(right)) return false;
      const leftParent = dirname(left);
      const rightParent = dirname(right);
      if (leftParent === left || rightParent === right) return false;
      left = leftParent;
      right = rightParent;
    }
  };
  let current = path;
  while (true) {
    if (sameLocation(resource, current)) return true;
    const parent = dirname(current);
    if (parent === current) return false;
    current = parent;
  }
}

export async function addResourceDiagnostics(
  inventory: ConfigInventory,
  store: SessionProjectionStore,
  journal: SessionEventJournal,
): Promise<ConfigInventory> {
  const latest = (await store.list()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  if (!latest) return inventory;
  const errors = (await journal.read(latest.piSessionId))
    .filter(event => event.payload.type === "error" &&
      (event.payload.code === "extension_load_error" || event.payload.code === "extension_error") &&
      typeof event.payload.body === "string")
    .sort((a, b) => b.ts.localeCompare(a.ts));
  const pathCache = new Map<string, string>();
  const identityCache = new Map<string, FileIdentity | null>();
  const diagnose = (resource: ResourceInfo): ResourceInfo => {
    if (resource.kind !== "extension") return resource;
    const resourcePath = normalizePath(resource.path, pathCache);
    const error = errors.find(event => {
      const body = event.payload.body as string;
      // ADR-0031 journals "path: detail"; require a path boundary, never a substring in a stack trace.
      const path = normalizePath(body.slice(0, body.indexOf(": ")), pathCache);
      if (process.platform === "win32") return matchesWindowsPath(resourcePath, path, identityCache);
      const prefix = resourcePath.endsWith(sep) ? resourcePath : `${resourcePath}${sep}`;
      return path === resourcePath || path.startsWith(prefix);
    });
    return { ...resource, lastError: error ? {
      sessionId: latest.sessionId, timestamp: error.ts, message: error.payload.body as string,
    } : undefined };
  };
  return {
    ...inventory,
    extensions: inventory.extensions.map(diagnose),
    packages: inventory.packages.map(pkg => ({ ...pkg, resources: pkg.resources.map(diagnose) })),
  };
}
