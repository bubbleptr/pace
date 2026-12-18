import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, writeFile, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, parse } from "node:path";
import { it, expect } from "vitest";
import type { ConfigInventory } from "@pace/core";
import { createFileSessionEventJournal } from "../persistence/session-event-journal";
import { createFileSessionProjectionStore } from "../persistence/session-projection-store";
import { addResourceDiagnostics } from "./resource-diagnostics";

it("associates only the latest session's extension errors with exact resource paths and directory children", async () => {
  const dir = await mkdtemp(join(tmpdir(), "pace-diagnostics-"));
  try {
    const store = createFileSessionProjectionStore({ dataDir: dir });
    for (const [id, updatedAt] of [["old", "2026-09-08T00:00:00Z"], ["new", "2026-09-09T00:00:00Z"]]) {
      await store.save({ sessionId: id, piSessionId: id, runtimeId: id, projectId: "p", cwd: "/", status: "idle", updatedAt });
    }
    await mkdir(join(dir, "sessions"));
    const event = (body: string, ts: string, code = "extension_load_error") => ({ type: "error", ts, payload: { type: "error", code, body } });
    await writeFile(join(dir, "sessions/new.jsonl"), [
      event("/kit/tool.ts: first failure", "2026-09-09T01:00:00Z"),
      event("/kit/tool.ts: handler failed", "2026-09-09T02:00:00Z", "extension_error"),
      event("/extensions/drop/index.ts: drop failed", "2026-09-09T03:00:00Z"),
      event("/kit/tool.ts.bak: wrong file", "2026-09-09T04:00:00Z"),
      event("/kit/tool.ts: model failed", "2026-09-09T05:00:00Z", "model_error"),
    ].map(e => JSON.stringify(e)).join("\n"));
    await writeFile(join(dir, "sessions/old.jsonl"), JSON.stringify(event("/kit/clean.ts: stale failure", "2026-09-08T00:00:00Z")));
    const extensions: ConfigInventory["extensions"] = ["/kit/tool.ts", "/kit/clean.ts", "/extensions/drop"].map(path => ({ kind: "extension", name: path, path, enabled: true, scope: "user", origin: "drop-in" }));
    const inventory: ConfigInventory = { packages: [{ source: "npm:kit", scope: "user", filtered: false, resources: extensions.slice(0, 2) }], extensions, skills: [], themes: [], promptTemplates: [] };
    const result = await addResourceDiagnostics(inventory, store, createFileSessionEventJournal({ dataDir: dir }));
    expect(result.packages[0].resources[0].lastError).toEqual({ sessionId: "new", timestamp: "2026-09-09T02:00:00Z", message: "/kit/tool.ts: handler failed" });
    expect(result.extensions[1].lastError).toBeUndefined();
    expect(result.extensions[2].lastError?.message).toBe("/extensions/drop/index.ts: drop failed");
    await store.save({ sessionId: "clean", piSessionId: "clean", runtimeId: "clean", projectId: "p", cwd: "/", status: "idle", updatedAt: "2026-09-10T00:00:00Z" });
    const clean = await addResourceDiagnostics(inventory, store, createFileSessionEventJournal({ dataDir: dir }));
    expect(clean.extensions.every(resource => !resource.lastError)).toBe(true);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

it("matches native directory descendants without matching a sibling prefix", async () => {
  const dir = await mkdtemp(join(tmpdir(), "pace-diagnostics-directory-"));
  try {
    const store = createFileSessionProjectionStore({ dataDir: dir });
    await store.save({ sessionId: "new", piSessionId: "new", runtimeId: "new", projectId: "p", cwd: dir, status: "idle", updatedAt: "2026-09-09T00:00:00Z" });
    await mkdir(join(dir, "sessions"));
    const resourceDir = join(dir, "extension");
    const siblingDir = join(dir, "extension-other");
    await mkdir(resourceDir);
    await mkdir(siblingDir);
    const child = join(resourceDir, "index.ts");
    const sibling = join(siblingDir, "index.ts");
    await writeFile(child, "");
    await writeFile(sibling, "");
    const event = (body: string, ts: string) => ({ type: "error", ts, payload: { type: "error", code: "extension_load_error", body } });
    await writeFile(join(dir, "sessions/new.jsonl"), [
      event(`${child}: child failure`, "2026-09-09T01:00:00Z"),
      event(`${sibling}: sibling failure`, "2026-09-09T02:00:00Z"),
    ].map(e => JSON.stringify(e)).join("\n"));
    const extensions: ConfigInventory["extensions"] = [{ kind: "extension", name: "extension", path: resourceDir, enabled: true, scope: "user", origin: "drop-in" }];
    const inventory: ConfigInventory = { packages: [], extensions, skills: [], themes: [], promptTemplates: [] };
    const result = await addResourceDiagnostics(inventory, store, createFileSessionEventJournal({ dataDir: dir }));
    expect(result.extensions[0].lastError?.message).toBe(`${child}: child failure`);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

it.skipIf(process.platform !== "win32")("matches Windows files and directory descendants with different path casing", async () => {
  const dir = await mkdtemp(join(tmpdir(), "pace-diagnostics-case-"));
  try {
    const store = createFileSessionProjectionStore({ dataDir: dir });
    await store.save({ sessionId: "new", piSessionId: "new", runtimeId: "new", projectId: "p", cwd: dir, status: "idle", updatedAt: "2026-09-09T00:00:00Z" });
    await mkdir(join(dir, "sessions"));
    const file = join(dir, "Tool.ts");
    const resourceDir = join(dir, "Extension");
    await writeFile(file, "");
    await mkdir(resourceDir);
    await writeFile(join(resourceDir, "Index.ts"), "");
    const fileBody = `${join(dir, "TOOL.TS")}: file failure`;
    const childBody = `${join(dir, "EXTENSION", "INDEX.TS")}: child failure`;
    const event = (body: string) => ({ type: "error", ts: "2026-09-09T01:00:00Z", payload: { type: "error", code: "extension_load_error", body } });
    await writeFile(join(dir, "sessions/new.jsonl"), [event(fileBody), event(childBody)].map(e => JSON.stringify(e)).join("\n"));
    const extensions: ConfigInventory["extensions"] = [file, resourceDir].map(path => ({ kind: "extension", name: path, path, enabled: true, scope: "user", origin: "drop-in" }));
    const result = await addResourceDiagnostics({ packages: [], extensions, skills: [], themes: [], promptTemplates: [] }, store, createFileSessionEventJournal({ dataDir: dir }));
    expect(result.extensions.map(resource => resource.lastError?.message)).toEqual([fileBody, childBody]);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

it.skipIf(process.platform !== "win32")("matches a missing descendant through a differently cased Windows directory", async () => {
  const dir = await mkdtemp(join(tmpdir(), "pace-diagnostics-missing-"));
  try {
    const store = createFileSessionProjectionStore({ dataDir: dir });
    await store.save({ sessionId: "new", piSessionId: "new", runtimeId: "new", projectId: "p", cwd: dir, status: "idle", updatedAt: "2026-09-09T00:00:00Z" });
    await mkdir(join(dir, "sessions"));
    const resourceDir = join(dir, "Extension");
    await mkdir(resourceDir);
    const body = `${join(dir, "EXTENSION", "missing", "index.ts")}: removed child`;
    await writeFile(join(dir, "sessions/new.jsonl"), JSON.stringify({ type: "error", ts: "2026-09-09T01:00:00Z", payload: { type: "error", code: "extension_load_error", body } }));
    const extensions: ConfigInventory["extensions"] = [resourceDir, join(dir, "Absent")].map(path => ({ kind: "extension", name: path, path, enabled: true, scope: "user", origin: "drop-in" }));
    const result = await addResourceDiagnostics({ packages: [], extensions, skills: [], themes: [], promptTemplates: [] }, store, createFileSessionEventJournal({ dataDir: dir }));
    expect(result.extensions.map(resource => resource.lastError?.message)).toEqual([body, undefined]);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

it.skipIf(process.platform !== "win32")("resolves junction ancestors for existing and missing descendants", async () => {
  const dir = await mkdtemp(join(tmpdir(), "pace-diagnostics-junction-"));
  try {
    const store = createFileSessionProjectionStore({ dataDir: dir });
    await store.save({ sessionId: "new", piSessionId: "new", runtimeId: "new", projectId: "p", cwd: dir, status: "idle", updatedAt: "2026-09-09T00:00:00Z" });
    await mkdir(join(dir, "sessions"));
    const targetParent = join(dir, "TargetParent");
    const target = join(targetParent, "Target");
    const link = join(dir, "linked");
    await mkdir(targetParent);
    await mkdir(target);
    await symlink(target, link, "junction");
    const body = `${join(dir, "LINKED", "missing", "index.ts")}: missing through junction`;
    await writeFile(join(dir, "sessions/new.jsonl"), JSON.stringify({ type: "error", ts: "2026-09-09T01:00:00Z", payload: { type: "error", code: "extension_load_error", body } }));
    const extensions: ConfigInventory["extensions"] = [target, targetParent, link].map(path => ({ kind: "extension", name: path, path, enabled: true, scope: "user", origin: "drop-in" }));
    const result = await addResourceDiagnostics({ packages: [], extensions, skills: [], themes: [], promptTemplates: [] }, store, createFileSessionEventJournal({ dataDir: dir }));
    expect(result.extensions.map(resource => resource.lastError?.message)).toEqual([body, body, body]);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

it.skipIf(process.platform !== "win32")("does not treat a missing junction target as a descendant of the link's parent", async () => {
  const dir = await mkdtemp(join(tmpdir(), "pace-diagnostics-junction-boundary-"));
  try {
    const store = createFileSessionProjectionStore({ dataDir: dir });
    await store.save({ sessionId: "new", piSessionId: "new", runtimeId: "new", projectId: "p", cwd: dir, status: "idle", updatedAt: "2026-09-09T00:00:00Z" });
    await mkdir(join(dir, "sessions"));
    const resource = join(dir, "Resource");
    const target = join(dir, "Outside");
    await mkdir(resource);
    await mkdir(target);
    await symlink(target, join(resource, "linked"), "junction");
    const body = `${join(resource, "linked", "missing.ts")}: outside resource`;
    await writeFile(join(dir, "sessions/new.jsonl"), JSON.stringify({ type: "error", ts: "2026-09-09T01:00:00Z", payload: { type: "error", code: "extension_load_error", body } }));
    const extensions: ConfigInventory["extensions"] = [resource, target].map(path => ({ kind: "extension", name: path, path, enabled: true, scope: "user", origin: "drop-in" }));
    const result = await addResourceDiagnostics({ packages: [], extensions, skills: [], themes: [], promptTemplates: [] }, store, createFileSessionEventJournal({ dataDir: dir }));
    expect(result.extensions.map(resource => resource.lastError?.message)).toEqual([undefined, body]);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

it.skipIf(process.platform !== "win32")("uses exact spelling for removed resources and matches the volume root", async () => {
  const dir = await mkdtemp(join(tmpdir(), "pace-diagnostics-removed-"));
  try {
    const store = createFileSessionProjectionStore({ dataDir: dir });
    await store.save({ sessionId: "new", piSessionId: "new", runtimeId: "new", projectId: "p", cwd: dir, status: "idle", updatedAt: "2026-09-09T00:00:00Z" });
    await mkdir(join(dir, "sessions"));
    const removed = join(dir, "missing.ts");
    const body = `${removed}: removed file`;
    await writeFile(join(dir, "sessions/new.jsonl"), JSON.stringify({ type: "error", ts: "2026-09-09T01:00:00Z", payload: { type: "error", code: "extension_load_error", body } }));
    const extensions: ConfigInventory["extensions"] = [removed, join(dir, "MISSING.TS"), parse(dir).root].map(path => ({ kind: "extension", name: path, path, enabled: true, scope: "user", origin: "drop-in" }));
    const result = await addResourceDiagnostics({ packages: [], extensions, skills: [], themes: [], promptTemplates: [] }, store, createFileSessionEventJournal({ dataDir: dir }));
    expect(result.extensions.map(resource => resource.lastError?.message)).toEqual([body, undefined, body]);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

it.skipIf(process.platform !== "win32")("matches a removed resource with an identical suffix under the same differently cased parent", async () => {
  const dir = await mkdtemp(join(tmpdir(), "pace-diagnostics-removed-parent-"));
  try {
    const store = createFileSessionProjectionStore({ dataDir: dir });
    await store.save({ sessionId: "new", piSessionId: "new", runtimeId: "new", projectId: "p", cwd: dir, status: "idle", updatedAt: "2026-09-09T00:00:00Z" });
    await mkdir(join(dir, "sessions"));
    await mkdir(join(dir, "Parent"));
    const body = `${join(dir, "PARENT", "removed", "tool.ts")}: removed file`;
    await writeFile(join(dir, "sessions/new.jsonl"), JSON.stringify({ type: "error", ts: "2026-09-09T01:00:00Z", payload: { type: "error", code: "extension_load_error", body } }));
    const extensions: ConfigInventory["extensions"] = [join(dir, "Parent", "removed", "tool.ts"), join(dir, "Parent", "REMOVED", "tool.ts")].map(path => ({ kind: "extension", name: path, path, enabled: true, scope: "user", origin: "drop-in" }));
    const result = await addResourceDiagnostics({ packages: [], extensions, skills: [], themes: [], promptTemplates: [] }, store, createFileSessionEventJournal({ dataDir: dir }));
    expect(result.extensions.map(resource => resource.lastError?.message)).toEqual([body, undefined]);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

it.skipIf(process.platform !== "win32")("does not associate different resources in a Windows case-sensitive directory", async (context) => {
  const dir = await mkdtemp(join(tmpdir(), "pace-diagnostics-sensitive-"));
  try {
    const sensitive = join(dir, "sensitive");
    await mkdir(sensitive);
    try {
      execFileSync("fsutil.exe", ["file", "setCaseSensitiveInfo", sensitive, "enable"], { stdio: "pipe" });
    } catch {
      context.skip();
      return;
    }
    const store = createFileSessionProjectionStore({ dataDir: dir });
    await store.save({ sessionId: "new", piSessionId: "new", runtimeId: "new", projectId: "p", cwd: dir, status: "idle", updatedAt: "2026-09-09T00:00:00Z" });
    await mkdir(join(dir, "sessions"));
    const lowerFile = join(sensitive, "tool.ts");
    const upperFile = join(sensitive, "TOOL.TS");
    const lowerDir = join(sensitive, "extension");
    const upperDir = join(sensitive, "EXTENSION");
    await writeFile(lowerFile, "lower", { flag: "wx" });
    await writeFile(upperFile, "upper", { flag: "wx" });
    await mkdir(lowerDir);
    await mkdir(upperDir);
    const child = join(upperDir, "index.ts");
    await writeFile(child, "");
    const fileBody = `${upperFile}: file failure`;
    const childBody = `${child}: child failure`;
    const missingBody = `${join(upperDir, "missing.ts")}: missing child`;
    const event = (body: string, ts = "2026-09-09T01:00:00Z") => ({ type: "error", ts, payload: { type: "error", code: "extension_load_error", body } });
    await writeFile(join(dir, "sessions/new.jsonl"), [event(fileBody), event(childBody), event(missingBody, "2026-09-09T02:00:00Z")].map(e => JSON.stringify(e)).join("\n"));
    const extensions: ConfigInventory["extensions"] = [lowerFile, upperFile, lowerDir, upperDir].map(path => ({ kind: "extension", name: path, path, enabled: true, scope: "user", origin: "drop-in" }));
    const result = await addResourceDiagnostics({ packages: [], extensions, skills: [], themes: [], promptTemplates: [] }, store, createFileSessionEventJournal({ dataDir: dir }));
    expect(result.extensions.map(resource => resource.lastError?.message)).toEqual([undefined, fileBody, undefined, missingBody]);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

it("matches a file symlink to the journaled error path when supported", async (context) => {
  const dir = await mkdtemp(join(tmpdir(), "pace-diagnostics-file-link-"));
  try {
    const store = createFileSessionProjectionStore({ dataDir: dir });
    await store.save({ sessionId: "new", piSessionId: "new", runtimeId: "new", projectId: "p", cwd: dir, status: "idle", updatedAt: "2026-09-09T00:00:00Z" });
    await mkdir(join(dir, "sessions"));
    const target = join(dir, "tool.ts");
    const link = join(dir, "linked.ts");
    await writeFile(target, "");
    try {
      await symlink(target, link, "file");
    } catch (error) {
      if (process.platform === "win32" && (error as NodeJS.ErrnoException).code === "EPERM") {
        context.skip();
        return;
      }
      throw error;
    }
    const body = `${target}: file target failed`;
    await writeFile(join(dir, "sessions/new.jsonl"), JSON.stringify({ type: "error", ts: "2026-09-09T01:00:00Z", payload: { type: "error", code: "extension_load_error", body } }));
    const extensions: ConfigInventory["extensions"] = [{ kind: "extension", name: "linked", path: link, enabled: true, scope: "user", origin: "drop-in" }];
    const inventory: ConfigInventory = { packages: [], extensions, skills: [], themes: [], promptTemplates: [] };
    const result = await addResourceDiagnostics(inventory, store, createFileSessionEventJournal({ dataDir: dir }));
    expect(result.extensions[0].lastError?.message).toBe(body);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

it("matches a resource path against a journaled error path through a directory link", async () => {
  const dir = await mkdtemp(join(tmpdir(), "pace-diagnostics-symlink-"));
  try {
    const store = createFileSessionProjectionStore({ dataDir: dir });
    await store.save({ sessionId: "new", piSessionId: "new", runtimeId: "new", projectId: "p", cwd: "/", status: "idle", updatedAt: "2026-09-09T00:00:00Z" });
    await mkdir(join(dir, "sessions"));
    // Pi may log the symlink-resolved real path even though the resource is
    // registered by its symlinked path (e.g. a package linked via `npm link`).
    const realDir = join(dir, "real");
    await mkdir(realDir);
    await writeFile(join(realDir, "tool.ts"), "");
    const linkDir = join(dir, "linked");
    await symlink(realDir, linkDir, process.platform === "win32" ? "junction" : "dir");
    const linkPath = join(linkDir, "tool.ts");
    const event = { type: "error", ts: "2026-09-09T01:00:00Z", payload: { type: "error", code: "extension_load_error", body: `${join(realDir, "tool.ts")}: symlink target failed` } };
    await writeFile(join(dir, "sessions/new.jsonl"), JSON.stringify(event));
    const extensions: ConfigInventory["extensions"] = [{ kind: "extension", name: "linked-tool", path: linkPath, enabled: true, scope: "user", origin: "drop-in" }];
    const inventory: ConfigInventory = { packages: [], extensions, skills: [], themes: [], promptTemplates: [] };
    const result = await addResourceDiagnostics(inventory, store, createFileSessionEventJournal({ dataDir: dir }));
    expect(result.extensions[0].lastError?.message).toBe(`${join(realDir, "tool.ts")}: symlink target failed`);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
