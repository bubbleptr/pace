import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  addProjectToRegistry,
  getProjectFromRegistry,
  getProjectRegistry,
  normalizeProjectPath,
  removeProjectFromRegistry,
  renameProjectInRegistry,
} from "@/entities/project/project-registry";
import { getVisibleProjectRegistry } from "@/entities/project/visible-registry";

describe("Project Registry", () => {
  let originalPlatform: string | undefined;
  beforeEach(() => {
    originalPlatform = document.documentElement.dataset.piguiPlatform;
    document.documentElement.dataset.piguiPlatform = "win32";
    window.localStorage.clear();
  });
  afterEach(() => {
    if (originalPlatform === undefined) delete document.documentElement.dataset.piguiPlatform;
    else document.documentElement.dataset.piguiPlatform = originalPlatform;
  });

  it("persists manually added local directories by normalized absolute path", () => {
    const first = addProjectToRegistry("/Users/void/code/opensource/Pig/./", {
      now: () => "2026-06-30T08:00:00.000Z",
    });
    const second = addProjectToRegistry("/Users/void/Documents/study", {
      now: () => "2026-06-30T09:00:00.000Z",
    });

    expect(first).toMatchObject({
      added: true,
      project: {
        id: "/Users/void/code/opensource/Pig",
        path: "/Users/void/code/opensource/Pig",
        displayName: "Pig",
        addedAt: "2026-06-30T08:00:00.000Z",
      },
    });
    expect(second).toMatchObject({
      added: true,
      project: {
        id: "/Users/void/Documents/study",
        path: "/Users/void/Documents/study",
        displayName: "study",
        addedAt: "2026-06-30T09:00:00.000Z",
      },
    });
    expect(getProjectRegistry().map((project) => project.id)).toEqual([
      "/Users/void/Documents/study",
      "/Users/void/code/opensource/Pig",
    ]);
    expect(window.localStorage.getItem("pig.projectRegistry.v1")).toBeNull();
    expect(JSON.parse(window.localStorage.getItem("pigui.projectRegistry.v1") ?? "[]"))
      .toHaveLength(2);
  });

  it("does not read obsolete pig namespace registry data", () => {
    window.localStorage.setItem(
      "pig.projectRegistry.v1",
      JSON.stringify([
        {
          id: "/Users/void/code/opensource/Pig",
          path: "/Users/void/code/opensource/Pig",
          displayName: "Pig",
          addedAt: "2026-06-30T08:00:00.000Z",
        },
      ]),
    );

    expect(getProjectRegistry()).toEqual([]);
  });

  it("selects an existing normalized path without creating a duplicate Project", () => {
    addProjectToRegistry("/Users/void/code/opensource/Pig", {
      now: () => "2026-06-30T08:00:00.000Z",
    });
    const duplicate = addProjectToRegistry("/Users/void/code/opensource/Pig/packages/../", {
      now: () => "2026-06-30T10:00:00.000Z",
    });

    expect(duplicate).toMatchObject({
      added: false,
      project: {
        id: "/Users/void/code/opensource/Pig",
        addedAt: "2026-06-30T08:00:00.000Z",
      },
    });
    expect(getProjectRegistry()).toHaveLength(1);
  });

  it("does not require Git metadata when adding a Project", () => {
    addProjectToRegistry("/Users/void/Documents/notes-without-git", {
      now: () => "2026-06-30T08:00:00.000Z",
    });

    expect(getProjectRegistry()[0]).toMatchObject({
      id: "/Users/void/Documents/notes-without-git",
      displayName: "notes-without-git",
    });
  });

  it("renames a Project display name without changing its identity or ordering", () => {
    addProjectToRegistry("/Users/void/code/opensource/Pig", {
      now: () => "2026-06-30T08:00:00.000Z",
    });
    addProjectToRegistry("/Users/void/Documents/study", {
      now: () => "2026-06-30T09:00:00.000Z",
    });

    const renamed = renameProjectInRegistry(
      "/Users/void/code/opensource/Pig/.",
      "  Pace Desktop  ",
    );

    expect(renamed).toMatchObject({
      id: "/Users/void/code/opensource/Pig",
      path: "/Users/void/code/opensource/Pig",
      displayName: "Pace Desktop",
      addedAt: "2026-06-30T08:00:00.000Z",
    });
    expect(getProjectRegistry().map((project) => project.displayName)).toEqual([
      "study",
      "Pace Desktop",
    ]);
  });

  it.each([
    ["c:\\", "C:/"],
    ["d:/Code\\Project/./src/../", "D:/Code/Project"],
    ["c:/../../folder", "C:/folder"],
    ["\\\\Server\\Share\\", "//Server/Share"],
    ["//Server/Share/../../folder", "//Server/Share/folder"],
    ["\\\\Server/Share\\a/./b/../", "//Server/Share/a"],
    ["/var/./log/../../../../tmp", "/tmp"],
    ["/not-a-drive:folder/file", "/not-a-drive:folder/file"],
    ["/", "/"],
  ])("normalizes absolute path %s", (input, expected) => {
    expect(normalizeProjectPath(input)).toBe(expected);
  });

  it.each(["", "relative/path", "C:", "c:folder", "C:..\\folder", "//server", "\\\\server\\", "//server/.", "//server/..", "//"])(
    "rejects nonabsolute or incomplete path %s",
    (input) => {
      expect(() => normalizeProjectPath(input)).toThrow("Project path must be an absolute local path.");
    },
  );

  it("never selects a different directory in a real Windows case-sensitive folder", ({ skip }) => {
    if (process.platform !== "win32") skip();
    const preferredTemp = join(process.env.LOCALAPPDATA ?? tmpdir(), "Temp", "opencode");
    const root = mkdtempSync(join(existsSync(preferredTemp) ? preferredTemp : tmpdir(), "pace-case-test-"));
    try {
      try {
        execFileSync("fsutil.exe", ["file", "setCaseSensitiveInfo", root, "enable"], { stdio: "ignore" });
      } catch {
        skip();
      }
      const upper = join(root, "Repo");
      const lower = join(root, "repo");
      mkdirSync(upper);
      mkdirSync(lower);
      expect(readdirSync(root).sort()).toEqual(["Repo", "repo"]);
      const a = statSync(upper, { bigint: true });
      const b = statSync(lower, { bigint: true });
      expect(a.dev === b.dev && a.ino === b.ino).toBe(false);
      const first = addProjectToRegistry(upper).project;
      let second: ReturnType<typeof addProjectToRegistry> | undefined;
      let error: unknown;
      try {
        second = addProjectToRegistry(lower);
      } catch (caught) {
        error = caught;
      }
      if (error) {
        expect(error).toBeInstanceOf(Error);
        expect((error as Error).message).toBe("Cannot verify Project path casing.");
        expect(getProjectRegistry()).toEqual([first]);
      } else {
        expect(second?.project.path).toBe(normalizeProjectPath(lower));
        expect(second?.project.id).not.toBe(first.id);
        expect(getProjectRegistry()).toHaveLength(2);
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("rejects unverified Windows case aliases and retains exact normalized paths", () => {
    const first = addProjectToRegistry("c:\\Work\\MyProject", {
      now: () => "2026-06-30T08:00:00.000Z",
    }).project;
    addProjectToRegistry("D:/Other", { now: () => "2026-06-30T09:00:00.000Z" });
    expect(addProjectToRegistry("C:/Work/MyProject/./")).toEqual({ added: false, project: first });
    expect(() => addProjectToRegistry("C:/work/myproject/./")).toThrow("Cannot verify Project path casing.");
    expect(getProjectFromRegistry("c:/WORK/MYPROJECT")).toBeNull();
    expect(renameProjectInRegistry("C:\\WORK\\myproject", "Unsafe")).toBeNull();
    removeProjectFromRegistry("c:/work/MYPROJECT");
    expect(getProjectRegistry().map((project) => project.id)).toEqual(["D:/Other", first.id]);
    expect(renameProjectInRegistry(first.id, "Renamed")).toMatchObject({ id: first.id });
    removeProjectFromRegistry(first.id);
    expect(getProjectRegistry().map((project) => project.id)).toEqual(["D:/Other"]);
  });

  it("rejects unverified UNC case aliases while retaining exact UNC identities", () => {
    const driveRoot = addProjectToRegistry("c:\\").project;
    const shareRoot = addProjectToRegistry("\\\\Server\\Share\\").project;
    expect(driveRoot.displayName).toBe("C:/");
    expect(shareRoot.displayName).toBe("Share");
    expect(addProjectToRegistry("//Server/Share/..")).toEqual({ added: false, project: shareRoot });
    expect(() => addProjectToRegistry("//server/share/..")).toThrow("Cannot verify Project path casing.");
    expect(getProjectFromRegistry("//SERVER/SHARE")).toBeNull();
    expect(renameProjectInRegistry(shareRoot.id, "Network")).toMatchObject({ id: shareRoot.id });
    removeProjectFromRegistry(shareRoot.id);
    expect(getProjectRegistry()).toEqual([driveRoot]);
  });

  it("keeps POSIX projects case-sensitive", () => {
    const first = addProjectToRegistry("/home/Project").project;
    const second = addProjectToRegistry("/home/project").project;
    expect(first.id).not.toBe(second.id);
    expect(getProjectFromRegistry("/home/PROJECT")).toBeNull();
    removeProjectFromRegistry("/home/project");
    expect(getProjectRegistry()).toEqual([first]);
  });

  it("keeps persisted Windows identities distinct and selects only an exact stored path", () => {
    const first = { id: "c:\\Code\\App", path: "c:\\Code\\App", displayName: "Custom", addedAt: "2026-06-30T08:00:00.000Z" };
    const duplicate = { id: "C:/code/app", path: "C:/code/app", displayName: "Duplicate", addedAt: "2026-06-30T10:00:00.000Z" };
    const other = { id: "/home/App", path: "/home/App", displayName: "App", addedAt: "2026-06-30T09:00:00.000Z" };
    window.localStorage.setItem("pigui.projectRegistry.v1", JSON.stringify([first, duplicate, other]));

    expect(getProjectRegistry()).toEqual([duplicate, other, { ...first, path: "C:/Code/App" }]);
    expect(getProjectFromRegistry(first.id)).toMatchObject({ id: first.id, displayName: "Custom" });
    expect(() => addProjectToRegistry("C:/code/App")).toThrow("Cannot verify Project path casing.");
    expect(addProjectToRegistry("C:/code/app").project.id).toBe(duplicate.id);
    expect(renameProjectInRegistry(first.id, "New")).toMatchObject({ id: first.id });
    expect(getProjectRegistry()).toHaveLength(3);
    removeProjectFromRegistry(first.id);
    expect(getProjectRegistry()).toEqual([duplicate, other]);
  });

  it("preserves distinct duplicate and invalid stored entries when changing another project", () => {
    const first = { id: "C:/Work/App", path: "C:/Work/App", displayName: "App", addedAt: "2026-06-30T08:00:00.000Z" };
    const duplicate = { id: "c:/work/app", path: "c:/work/app", displayName: "Older custom name", addedAt: "2026-06-30T07:00:00.000Z" };
    const invalid = { id: "relative", path: "relative", displayName: "Legacy", addedAt: "2026-06-30T06:00:00.000Z" };
    window.localStorage.setItem("pigui.projectRegistry.v1", JSON.stringify([first, duplicate, invalid]));

    expect(getProjectRegistry()).toEqual([first, { ...duplicate, path: "C:/work/app" }]);
    addProjectToRegistry("/home/other", { now: () => "2026-06-30T09:00:00.000Z" });
    renameProjectInRegistry("/home/other", "Other");
    const stored = JSON.parse(window.localStorage.getItem("pigui.projectRegistry.v1") ?? "[]");
    expect(stored).toContainEqual(first);
    expect(stored).toContainEqual(duplicate);
    expect(stored).toContainEqual(invalid);
  });

  it.each(["linux", "darwin"])("retains POSIX leading slash behavior on %s", (platform) => {
    const previous = document.documentElement.dataset.piguiPlatform;
    document.documentElement.dataset.piguiPlatform = platform;
    try {
      expect(normalizeProjectPath("//home/Project/../Other")).toBe("/home/Other");
      expect(normalizeProjectPath("///home/Project")).toBe("/home/Project");
      expect(normalizeProjectPath("//server")).toBe("/server");
      const upper = addProjectToRegistry("//home/Project").project;
      const lower = addProjectToRegistry("//home/project").project;
      expect(upper.id).toBe("/home/Project");
      expect(lower.id).toBe("/home/project");
      expect(getProjectRegistry()).toHaveLength(2);
    } finally {
      if (previous === undefined) delete document.documentElement.dataset.piguiPlatform;
      else document.documentElement.dataset.piguiPlatform = previous;
    }
  });

  it("defaults ambiguous double slashes to the historical POSIX behavior when the platform is unknown", () => {
    const previous = document.documentElement.dataset.piguiPlatform;
    delete document.documentElement.dataset.piguiPlatform;
    try {
      expect(normalizeProjectPath("//home/Project/../Other")).toBe("/home/Other");
    } finally {
      if (previous !== undefined) document.documentElement.dataset.piguiPlatform = previous;
    }
  });

  it("does not guess that a legacy single-slash path is a selected UNC path", () => {
    const previous = document.documentElement.dataset.piguiPlatform;
    document.documentElement.dataset.piguiPlatform = "win32";
    try {
      const legacy = { id: "/server/share", path: "/server/share", displayName: "Legacy", addedAt: "2026-06-30T08:00:00.000Z" };
      window.localStorage.setItem("pigui.projectRegistry.v1", JSON.stringify([legacy]));
      const selected = addProjectToRegistry("\\\\server\\share", { now: () => "2026-06-30T09:00:00.000Z" });
      expect(selected).toMatchObject({ added: true, project: { id: "//server/share" } });
      expect(getProjectRegistry()).toEqual([selected.project, legacy]);
      expect(getProjectFromRegistry(legacy.id)).toEqual(legacy);
    } finally {
      if (previous === undefined) delete document.documentElement.dataset.piguiPlatform;
      else document.documentElement.dataset.piguiPlatform = previous;
    }
  });

  it("keeps distinct historical Windows IDs visible and deletes only the selected ID", () => {
    const first = { id: "C:/Work/App", path: "C:/Work/App", displayName: "First", addedAt: "2026-06-30T08:00:00.000Z" };
    const second = { id: "c:/work/app", path: "c:/work/app", displayName: "Second", addedAt: "2026-06-30T09:00:00.000Z" };
    window.localStorage.setItem("pigui.projectRegistry.v1", JSON.stringify([first, second]));
    expect(getProjectRegistry()).toEqual([{ ...second, path: "C:/work/app" }, first]);
    expect(getProjectFromRegistry(second.id)).toEqual({ ...second, path: "C:/work/app" });
    expect(renameProjectInRegistry(second.id, "Second renamed")).toMatchObject({ id: second.id });
    removeProjectFromRegistry(first.id);
    expect(getProjectRegistry()).toEqual([{ ...second, path: "C:/work/app", displayName: "Second renamed" }]);
  });

  it("refuses deletion by stored alias when POSIX records project to the same ID", () => {
    const first = { id: "/old-a", path: "/same", displayName: "A", addedAt: "2026-06-30T08:00:00.000Z" };
    const second = { id: "/old-b", path: "/same", displayName: "B", addedAt: "2026-06-30T09:00:00.000Z" };
    window.localStorage.setItem("pigui.projectRegistry.v1", JSON.stringify([first, second]));
    expect(() => removeProjectFromRegistry(first.id)).toThrow("Cannot remove Project: its ID is shared by multiple records.");
    expect(JSON.parse(window.localStorage.getItem("pigui.projectRegistry.v1") ?? "[]")).toEqual([first, second]);
    expect(getProjectFromRegistry("/same")).toMatchObject({ displayName: "A" });
  });

  it("retains the historical normalized POSIX identity while accepting the stored ID", () => {
    const stored = { id: "/older-id", path: "/home/./Project/", displayName: "Custom", addedAt: "2026-06-30T08:00:00.000Z" };
    window.localStorage.setItem("pigui.projectRegistry.v1", JSON.stringify([stored]));
    const projected = { ...stored, id: "/home/Project", path: "/home/Project" };

    expect(getProjectRegistry()).toEqual([projected]);
    expect(getProjectFromRegistry("/older-id")).toEqual(projected);
    expect(getProjectFromRegistry("/home/Project")).toEqual(projected);
    expect(renameProjectInRegistry("/older-id", "Renamed")).toMatchObject({ id: projected.id, displayName: "Renamed" });
    removeProjectFromRegistry("/older-id");
    expect(getProjectRegistry()).toEqual([]);
  });

  it("uses a stored Windows ID independently of its path", () => {
    const stored = { id: "historical-id", path: "C:/Work/Project", displayName: "Custom", addedAt: "2026-06-30T08:00:00.000Z" };
    window.localStorage.setItem("pigui.projectRegistry.v1", JSON.stringify([stored]));

    expect(getProjectFromRegistry("historical-id")).toEqual(stored);
    expect(renameProjectInRegistry("historical-id", "Renamed")).toMatchObject({ id: stored.id, displayName: "Renamed" });
    removeProjectFromRegistry("historical-id");
    expect(getProjectRegistry()).toEqual([]);
  });

  it("retains the HEAD projected identity for an unmarked legacy UNC record", () => {
    const stored = { id: "//server/share", path: "//server/share", displayName: "Share", addedAt: "2026-06-30T08:00:00.000Z" };
    window.localStorage.setItem("pigui.projectRegistry.v1", JSON.stringify([stored]));
    expect(getProjectRegistry()).toContainEqual({ ...stored, id: "/server/share", path: "/server/share" });
    expect(JSON.parse(window.localStorage.getItem("pigui.projectRegistry.v1") ?? "[]")).toEqual([stored]);
  });

  it("retains legacy double-slash entries that are incomplete as UNC paths", () => {
    const stored = { id: "//server", path: "//server", displayName: "Server", addedAt: "2026-06-30T08:00:00.000Z" };
    window.localStorage.setItem("pigui.projectRegistry.v1", JSON.stringify([stored]));
    expect(getProjectRegistry()).toEqual([{ ...stored, id: "/server", path: "/server" }]);
    expect(getProjectFromRegistry("/server")).toMatchObject({ displayName: "Server" });
  });

  it("uses the HEAD identity and sidebar path for unmarked UNC dot segments across the share", () => {
    const stored = { id: "//server/share/../../folder", path: "//server/share/../../folder", displayName: "Folder", addedAt: "2026-06-30T08:00:00.000Z" };
    window.localStorage.setItem("pigui.projectRegistry.v1", JSON.stringify([stored]));
    expect(getVisibleProjectRegistry()).toMatchObject([{ id: "/folder", path: "/folder" }]);
    expect(getProjectFromRegistry("/folder")).toMatchObject({ id: "/folder", path: "/folder" });
    expect(JSON.parse(window.localStorage.getItem("pigui.projectRegistry.v1") ?? "[]")).toEqual([stored]);
    expect(getVisibleProjectRegistry()).toMatchObject([{ id: "/folder", path: "/folder" }]);
  });

  it("prioritizes the synchronous bridge platform before and after DOMContentLoaded", () => {
    const originalPace = Object.getOwnPropertyDescriptor(window, "pace");
    Object.defineProperty(window, "pace", { value: { platform: "win32" }, configurable: true });
    delete document.documentElement.dataset.piguiPlatform;
    try {
      const project = addProjectToRegistry("//server/share").project;
      expect(project.id).toBe("//server/share");
      expect(getProjectRegistry()).toContainEqual(project);
      document.documentElement.dataset.piguiPlatform = "win32";
      window.dispatchEvent(new Event("DOMContentLoaded"));
      expect(getProjectRegistry()).toContainEqual(project);
      document.documentElement.dataset.piguiPlatform = "linux";
      expect(getProjectRegistry()).toContainEqual(project);
    } finally {
      if (originalPace) Object.defineProperty(window, "pace", originalPace);
      else delete window.pace;
    }
  });

  it("marks new UNC projects and preserves their identities on reload", () => {
    const project = addProjectToRegistry("//server/share").project;
    expect(project.id).toBe("//server/share");
    const stored = JSON.parse(window.localStorage.getItem("pigui.projectRegistry.v1") ?? "[]");
    expect(stored[0]).toMatchObject({ pathFormat: "windows-unc-v1" });
    expect(getProjectRegistry()).toContainEqual(project);
  });

  it("removes only the targeted POSIX project when stored IDs are shared", () => {
    const a = { id: "legacy", path: "/a", displayName: "A", addedAt: "2026-06-30T08:00:00.000Z" };
    const b = { id: "legacy", path: "/b", displayName: "B", addedAt: "2026-06-30T09:00:00.000Z" };
    window.localStorage.setItem("pigui.projectRegistry.v1", JSON.stringify([a, b]));
    removeProjectFromRegistry("/a");
    expect(JSON.parse(window.localStorage.getItem("pigui.projectRegistry.v1") ?? "[]")).toEqual([b]);
    expect(getProjectRegistry()).toEqual([{ ...b, id: "/b" }]);
  });

  it("prioritizes projected IDs over conflicting stored aliases", () => {
    const a = { id: "/b", path: "/a", displayName: "A", addedAt: "2026-06-30T08:00:00.000Z" };
    const b = { id: "/a", path: "/b", displayName: "B", addedAt: "2026-06-30T09:00:00.000Z" };
    window.localStorage.setItem("pigui.projectRegistry.v1", JSON.stringify([a, b]));
    expect(getProjectFromRegistry("/a")).toMatchObject({ id: "/a", displayName: "A" });
    expect(renameProjectInRegistry("/a", "Renamed A")).toMatchObject({ id: "/a", displayName: "Renamed A" });
    removeProjectFromRegistry("/a");
    expect(JSON.parse(window.localStorage.getItem("pigui.projectRegistry.v1") ?? "[]")).toEqual([b]);
  });

  it("refuses ambiguous case-folded path aliases when distinct IDs exist", () => {
    const a = { id: "C:/Work/App", path: "C:/Work/App", displayName: "A", addedAt: "2026-06-30T08:00:00.000Z" };
    const b = { id: "c:/work/app", path: "c:/work/app", displayName: "B", addedAt: "2026-06-30T09:00:00.000Z" };
    window.localStorage.setItem("pigui.projectRegistry.v1", JSON.stringify([a, b]));
    expect(getProjectFromRegistry("C:/WORK/APP")).toBeNull();
    expect(renameProjectInRegistry("C:/WORK/APP", "Unsafe")).toBeNull();
    removeProjectFromRegistry("C:/WORK/APP");
    expect(JSON.parse(window.localStorage.getItem("pigui.projectRegistry.v1") ?? "[]")).toEqual([a, b]);
  });

  it("refuses ambiguous stored aliases without modifying either project", () => {
    const a = { id: "legacy", path: "/a", displayName: "A", addedAt: "2026-06-30T08:00:00.000Z" };
    const b = { id: "legacy", path: "/b", displayName: "B", addedAt: "2026-06-30T09:00:00.000Z" };
    window.localStorage.setItem("pigui.projectRegistry.v1", JSON.stringify([a, b]));
    expect(getProjectFromRegistry("legacy")).toBeNull();
    expect(renameProjectInRegistry("legacy", "Unsafe")).toBeNull();
    removeProjectFromRegistry("legacy");
    expect(JSON.parse(window.localStorage.getItem("pigui.projectRegistry.v1") ?? "[]")).toEqual([a, b]);
  });

  it("targets the visible first project when multiple stored records project to its ID", () => {
    const first = { id: "/legacy-a", path: "/same", displayName: "Visible", addedAt: "2026-06-30T08:00:00.000Z" };
    const hidden = { id: "/legacy-b", path: "/same/.", displayName: "Hidden", addedAt: "2026-06-30T09:00:00.000Z" };
    window.localStorage.setItem("pigui.projectRegistry.v1", JSON.stringify([first, hidden]));
    const [visible] = getVisibleProjectRegistry();
    expect(visible).toMatchObject({ id: "/same", path: "/same", displayName: "Visible" });
    expect(getProjectFromRegistry(visible.id)).toEqual(visible);
    expect(renameProjectInRegistry(visible.id, "Renamed")).toMatchObject({ id: "/same", displayName: "Renamed" });
    expect(JSON.parse(window.localStorage.getItem("pigui.projectRegistry.v1") ?? "[]")).toEqual([{ ...first, displayName: "Renamed" }, hidden]);
    expect(getVisibleProjectRegistry()).toMatchObject([{ id: "/same", displayName: "Renamed" }]);
    expect(() => removeProjectFromRegistry(visible.id)).toThrow("Cannot remove Project: its ID is shared by multiple records.");
    expect(JSON.parse(window.localStorage.getItem("pigui.projectRegistry.v1") ?? "[]")).toEqual([{ ...first, displayName: "Renamed" }, hidden]);
    expect(getVisibleProjectRegistry()).toMatchObject([{ id: "/same", displayName: "Renamed" }]);
  });

  it("rejects deleting an ID that would rebound to a different hidden path", () => {
    const first = { id: "C:/identity", path: "C:/first", displayName: "First", addedAt: "2026-06-30T08:00:00.000Z" };
    const hidden = { id: "C:/identity", path: "C:/second", displayName: "Hidden", addedAt: "2026-06-30T09:00:00.000Z" };
    window.localStorage.setItem("pigui.projectRegistry.v1", JSON.stringify([first, hidden]));
    expect(getVisibleProjectRegistry()).toEqual([first]);
    expect(() => removeProjectFromRegistry(first.id)).toThrow("Cannot remove Project: its ID is shared by another path.");
    expect(JSON.parse(window.localStorage.getItem("pigui.projectRegistry.v1") ?? "[]")).toEqual([first, hidden]);
    expect(getVisibleProjectRegistry()).toEqual([first]);
  });

  it("rejects selecting a hidden project whose ID belongs to a different visible path", () => {
    const first = { id: "C:/identity", path: "C:/first", displayName: "First", addedAt: "2026-06-30T08:00:00.000Z" };
    const hidden = { id: "C:/identity", path: "C:/second", displayName: "Hidden", addedAt: "2026-06-30T09:00:00.000Z" };
    window.localStorage.setItem("pigui.projectRegistry.v1", JSON.stringify([first, hidden]));
    expect(() => addProjectToRegistry("C:/second")).toThrow("Project ID already belongs to another path.");
    expect(() => addProjectToRegistry("c:/SECOND")).toThrow("Cannot verify Project path casing.");
    expect(JSON.parse(window.localStorage.getItem("pigui.projectRegistry.v1") ?? "[]")).toEqual([first, hidden]);
    expect(getVisibleProjectRegistry()).toEqual([first]);
    expect(getProjectFromRegistry(first.id)).toEqual(first);
  });

  it("does not select a case-different hidden path with the same visible ID", () => {
    const first = { id: "C:/identity", path: "C:/work/Repo", displayName: "First", addedAt: "2026-06-30T08:00:00.000Z" };
    const hidden = { id: "C:/identity", path: "C:/work/repo", displayName: "Hidden", addedAt: "2026-06-30T09:00:00.000Z" };
    window.localStorage.setItem("pigui.projectRegistry.v1", JSON.stringify([first, hidden]));
    expect(() => addProjectToRegistry(hidden.path)).toThrow("Project ID already belongs to another path.");
    expect(JSON.parse(window.localStorage.getItem("pigui.projectRegistry.v1") ?? "[]")).toEqual([first, hidden]);
    expect(getVisibleProjectRegistry()).toEqual([first]);
  });

  it("rejects deleting duplicate IDs even when their Windows paths match", () => {
    const first = { id: "C:/identity", path: "C:/work/app", displayName: "First", addedAt: "2026-06-30T08:00:00.000Z" };
    const hidden = { id: "C:/identity", path: "c:/WORK/app/.", displayName: "Hidden", addedAt: "2026-06-30T09:00:00.000Z" };
    window.localStorage.setItem("pigui.projectRegistry.v1", JSON.stringify([first, hidden]));
    expect(() => removeProjectFromRegistry(first.id)).toThrow("Cannot remove Project: its ID is shared by multiple records.");
    expect(JSON.parse(window.localStorage.getItem("pigui.projectRegistry.v1") ?? "[]")).toEqual([first, hidden]);
    expect(getProjectFromRegistry(first.id)).toEqual(first);
    expect(getVisibleProjectRegistry()).toEqual([first]);
  });

  it("checks hidden identity conflicts even if a matching path is already visible", () => {
    const first = { id: "C:/new", path: "C:/new", displayName: "First", addedAt: "2026-06-30T08:00:00.000Z" };
    const hidden = { id: "C:/new", path: "C:/other", displayName: "Hidden", addedAt: "2026-06-30T09:00:00.000Z" };
    window.localStorage.setItem("pigui.projectRegistry.v1", JSON.stringify([first, hidden]));
    expect(() => addProjectToRegistry("c:/NEW")).toThrow("Project ID already belongs to another path.");
    expect(JSON.parse(window.localStorage.getItem("pigui.projectRegistry.v1") ?? "[]")).toEqual([first, hidden]);
  });

  it.each(["C:/new", "c:/NEW"])("rejects an existing Windows ID belonging to a different path: %s", (path) => {
    const existing = { id: "C:/new", path: "C:/old", displayName: "Old", addedAt: "2026-06-30T08:00:00.000Z" };
    window.localStorage.setItem("pigui.projectRegistry.v1", JSON.stringify([existing]));
    expect(() => addProjectToRegistry(path)).toThrow("Project ID already belongs to another path.");
    expect(JSON.parse(window.localStorage.getItem("pigui.projectRegistry.v1") ?? "[]")).toEqual([existing]);
    expect(getVisibleProjectRegistry()).toEqual([existing]);
    expect(getProjectFromRegistry(existing.id)).toEqual(existing);
  });

  it("ignores blank Project display names", () => {
    addProjectToRegistry("/Users/void/code/opensource/Pig", {
      now: () => "2026-06-30T08:00:00.000Z",
    });

    expect(renameProjectInRegistry("/Users/void/code/opensource/Pig", "   ")).toBeNull();
    expect(getProjectRegistry()[0]).toMatchObject({
      displayName: "Pig",
    });
  });
});
