import { describe, expect, it } from "vitest";
import type { SessionChanges } from "@pace/core";
import {
  findSessionChangeTarget,
  findSessionFileTarget,
  parseSessionChangeLink,
} from "./session-change-link";

const changes: SessionChanges = {
  sessionId: "review", state: "ready", checkoutRoot: "/work/repo", repositoryRoot: "/work/repo",
  generatedAt: "2026-09-10T00:00:00Z", truncated: false, omittedFileCount: 0,
  totals: { files: 1, additions: 1, deletions: 1, binaryFiles: 0, conflictedFiles: 0 },
  files: [{ path: "src/new name.ts", previousPath: "src/old name.ts", kind: "renamed", staged: true,
    unstaged: false, additions: 1, deletions: 1, binary: false, patchTruncated: false }],
};

describe("Session change links", () => {
  it("resolves a nested project's encoded old path to the current renamed diff", () => {
    const diffRoot = "/work/repo/apps/client";
    const link = parseSessionChangeLink("./src/../src/old%20name.ts:12:4", diffRoot)!;
    expect(findSessionChangeTarget(link, changes, diffRoot)).toEqual({
      sessionId: "review", path: "src/new name.ts", line: 12,
    });
  });

  it("does not guess by basename or map another checkout into this review", () => {
    for (const href of ["new%20name.ts", "/other/repo/src/new%20name.ts", "../src/new%20name.ts"]) {
      expect(findSessionChangeTarget(parseSessionChangeLink(href, changes.checkoutRoot)!, changes)).toBeNull();
    }
    expect(findSessionChangeTarget(parseSessionChangeLink("src/new%20name.ts", changes.checkoutRoot)!, {
      ...changes, state: "clean", files: [],
    })).toBeNull();
  });

  it("leaves web URLs, document anchors and unsafe schemes out of file navigation", () => {
    for (const href of ["https://example.com/src/new%20name.ts#L12", "//example.com/src/new%20name.ts", "mailto:test@example.com", "#L12", "javascript:alert(1)", "data:text/plain,hi", "file://remote/work/repo/src/new%20name.ts", "src/%00bad.ts", "src/%broken"]) {
      expect(parseSessionChangeLink(href, changes.checkoutRoot)).toBeNull();
    }
  });
});

describe("Windows session links", () => {
  it("resolves drive cwd, mixed separators, spaces, dot segments and line suffixes", () => {
    expect(parseSessionChangeLink(".\\src\\..\\src\\old%20name.ts:12:4", "D:\\Work Dir\\Repo"))
      .toEqual({ absolutePath: "D:/Work Dir/Repo/src/old name.ts", line: 12 });
    expect(parseSessionChangeLink("d:/WORK DIR/repo/src/new name.ts#L7-L9", "D:\\Work Dir\\Repo"))
      .toEqual({ absolutePath: "d:/WORK DIR/repo/src/new name.ts", line: 7 });
  });

  it("matches current and renamed Git paths case-insensitively on Windows", () => {
    const root = "D:\\Work Dir\\Repo";
    for (const href of ["d:/work dir/repo/SRC/NEW%20NAME.ts#L3", "src\\OLD name.ts:3"]) {
      const link = parseSessionChangeLink(href, root)!;
      expect(findSessionChangeTarget(link, changes, root)).toEqual({
        sessionId: "review", path: "src/new name.ts", line: 3,
      });
    }
  });

  it("resolves UNC cwd and matches the share and path case-insensitively", () => {
    const root = "\\\\Server\\Share\\Team Repo";
    const link = parseSessionChangeLink("..\\Team Repo\\src\\old name.ts#L5", root)!;
    expect(link).toEqual({ absolutePath: "//Server/Share/Team Repo/src/old name.ts", line: 5 });
    expect(findSessionChangeTarget(link, changes, "\\\\server\\share\\team repo")).toEqual({
      sessionId: "review", path: "src/new name.ts", line: 5,
    });
    expect(findSessionFileTarget(link, "review", root)).toEqual({
      sessionId: "review", path: "src/old name.ts", line: 5,
    });
  });

  it("handles drive and UNC roots in Files fallback and preserves Git separators", () => {
    expect(findSessionFileTarget(parseSessionChangeLink("src\\a.ts:2", "D:\\")!, "review", "d:\\"))
      .toEqual({ sessionId: "review", path: "src/a.ts", line: 2 });
    expect(findSessionFileTarget(parseSessionChangeLink("src\\a.ts", "\\\\server\\share")!, "review", "\\\\SERVER\\SHARE\\"))
      .toEqual({ sessionId: "review", path: "src/a.ts" });
  });

  it("rejects different drives, shares, sibling prefixes, traversal and .git", () => {
    const root = "D:\\work\\repo";
    for (const href of ["E:\\work\\repo\\src\\a.ts", "D:\\work\\repo2\\a.ts", "..\\outside.ts", "src/%2e%2e/%2e%2e/outside.ts", ".GIT\\config", ".git.\\config", "src\\file.ts:secret", "src/%2e%2e/.git/config"]) {
      const link = parseSessionChangeLink(href, root);
      expect(link && findSessionFileTarget(link, "review", root)).toBeFalsy();
      expect(link && findSessionChangeTarget(link, changes, root)).toBeFalsy();
    }
    const link = parseSessionChangeLink("\\\\server\\other\\file.ts", "\\\\server\\share\\repo");
    expect(link && findSessionFileTarget(link, "review", "\\\\server\\share\\repo")).toBeFalsy();
  });

  it("rejects external URLs, drive-relative paths and malformed UNC roots", () => {
    for (const href of ["https://example.com/a.ts", "//example.com/a.ts", "file://remote/a.ts", "D:relative.ts", "javascript:alert(1)", "src/%00bad.ts", "src/%broken"]) {
      expect(parseSessionChangeLink(href, "D:\\work\\repo")).toBeNull();
    }
    expect(parseSessionChangeLink("src/a.ts", "\\\\server")).toBeNull();
    expect(parseSessionChangeLink("src/a.ts", "D:relative")).toBeNull();
  });

  it("rejects encoded protocol-relative and external file URLs", () => {
    for (const href of ["%2f%2fexample.com/a.ts", "file://remote/share/a.ts", "file:////remote/share/a.ts", "file:///\\\\remote\\share\\a.ts", "%5c%5cremote%5cshare%5ca.ts", "https:%2f%2fexample.com/a.ts", "src%3Fa.ts"]) {
      expect(parseSessionChangeLink(href, "D:\\work\\repo")).toBeNull();
    }
  });

  it("does not treat a malicious change path or .git target as a match", () => {
    const unsafe = { ...changes, files: [{ ...changes.files[0]!, path: "../outside.ts", previousPath: ".GIT/config" }] };
    expect(findSessionChangeTarget({ absolutePath: "D:/work/outside.ts" }, unsafe, "D:\\work\\repo")).toBeNull();
    expect(findSessionChangeTarget({ absolutePath: "D:/work/repo/.GIT/config" }, unsafe, "D:\\work\\repo")).toBeNull();
    const unsafeRename = { ...changes, files: [{ ...changes.files[0]!, path: "../outside.ts" }] };
    expect(findSessionChangeTarget({ absolutePath: "D:/work/repo/src/old name.ts" }, unsafeRename, "D:\\work\\repo")).toBeNull();
  });

  it("does not resolve drive-root-relative links inside the cwd", () => {
    const root = "D:\\work\\repo";
    for (const href of ["\\src\\a.ts", "%5csrc%5ca.ts"]) {
      const link = parseSessionChangeLink(href, root);
      expect(link && findSessionFileTarget(link, "review", root)).toBeFalsy();
      expect(link && findSessionChangeTarget(link, {
        ...changes, files: [{ ...changes.files[0]!, path: "src/a.ts" }],
      }, root)).toBeFalsy();
    }
  });

  it.each([
    ["https%3Aplan.txt", "/work/repo/https:plan.txt"],
    ["foo%3A/file.ts", "/work/repo/foo:/file.ts"],
    ["a%3A/file.ts", "/work/repo/a:/file.ts"],
  ])("resolves encoded colon in POSIX relative href %s", (href, absolutePath) => {
    const link = parseSessionChangeLink(href, "/work/repo");
    expect(link).toEqual({ absolutePath });
    expect(findSessionFileTarget(link!, "review", "/work/repo")?.path)
      .toBe(absolutePath.slice("/work/repo/".length));
  });

  it("accepts encoded colons in POSIX filenames without accepting encoded URL schemes", () => {
    expect(parseSessionChangeLink("name%3Avalue.ts", "/work/repo"))
      .toEqual({ absolutePath: "/work/repo/name:value.ts" });
    for (const href of ["https%3A%2F%2Fexample.com/a.ts", "%6a%61%76%61%73%63%72%69%70%74%3Aalert(1)", "file%3A%2F%2Fremote/share/a.ts", "mailto%3Auser@example.com", "custom%3A%2F%2Fexample.com/a.ts", "data%3Atext/plain,hi"]) {
      expect(parseSessionChangeLink(href, "/work/repo")).toBeNull();
    }
  });

  it("accepts local file URL variants but rejects remote authorities", () => {
    for (const href of ["file://localhost/work/repo/a.ts", "file:/work/repo/a.ts", "file:///work/repo/a.ts"]) {
      expect(parseSessionChangeLink(href, "/work/repo"))
        .toEqual({ absolutePath: "/work/repo/a.ts" });
    }
    for (const href of ["file://remote/work/repo/a.ts", "file://localhost.evil/work/repo/a.ts", "file://%72emote/work/repo/a.ts"]) {
      expect(parseSessionChangeLink(href, "/work/repo")).toBeNull();
    }
    for (const href of ["file://localhost/D:/work/repo/a.ts", "file:/D:/work/repo/a.ts"]) {
      expect(parseSessionChangeLink(href, "D:\\work\\repo"))
        .toEqual({ absolutePath: "D:/work/repo/a.ts" });
    }
  });

  it("accepts local file URLs and encoded POSIX filename punctuation", () => {
    expect(parseSessionChangeLink("file:///D:/work/repo/src/a.ts#L4", "D:\\work\\repo"))
      .toEqual({ absolutePath: "D:/work/repo/src/a.ts", line: 4 });
    expect(parseSessionChangeLink("src/name%3Ftest.ts", "/work/repo"))
      .toEqual({ absolutePath: "/work/repo/src/name?test.ts" });
  });

  it("treats final dot segments as directories", () => {
    for (const href of ["src/deep/.", "src/deep/../"]) {
      const link = parseSessionChangeLink(href, "D:\\work\\repo")!;
      expect(findSessionFileTarget(link, "review", "D:\\work\\repo")).toBeNull();
    }
    const link = parseSessionChangeLink("src/deep/..", "/work/repo")!;
    expect(findSessionFileTarget(link, "review", "/work/repo")).toBeNull();
  });

  it("preserves POSIX case sensitivity and rejects traversal in supplied link objects", () => {
    expect(findSessionFileTarget({ absolutePath: "/work/repo/../outside.ts" }, "review", "/work/repo")).toBeNull();
    expect(findSessionChangeTarget({ absolutePath: "/WORK/repo/src/new name.ts" }, changes)).toBeNull();
    expect(findSessionFileTarget({ absolutePath: "/work/repo/src/../../outside.ts" }, "review", "/work/repo")).toBeNull();
  });
});

describe("POSIX literal backslash links", () => {
  it("resolves and matches a percent-encoded backslash in a filename", () => {
    const root = "/tmp/project";
    const link = parseSessionChangeLink("file%5Cname.ts", root);
    expect(link).toEqual({ absolutePath: "/tmp/project/file\\name.ts" });
    const matching = { ...changes, files: [{ ...changes.files[0]!, path: "file\\name.ts" }] };
    expect(findSessionChangeTarget(link!, matching, root)).toEqual({
      sessionId: "review", path: "file\\name.ts", line: undefined,
    });
    expect(findSessionFileTarget(link!, "review", root)).toEqual({
      sessionId: "review", path: "file\\name.ts",
    });
  });

  it("matches a supplied POSIX path with a literal backslash", () => {
    const link = { absolutePath: "/tmp/project/dir/file\\name.ts" };
    const matching = { ...changes, files: [{ ...changes.files[0]!, path: "dir/file\\name.ts" }] };
    expect(findSessionChangeTarget(link, matching, "/tmp/project")?.path).toBe("dir/file\\name.ts");
    expect(findSessionFileTarget(link, "review", "/tmp/project")?.path).toBe("dir/file\\name.ts");
  });

  it("preserves an encoded leading backslash as a POSIX filename", () => {
    const link = parseSessionChangeLink("%5Cfile.ts", "/tmp/project");
    expect(link).toEqual({ absolutePath: "/tmp/project/\\file.ts" });
    expect(findSessionFileTarget(link!, "review", "/tmp/project")?.path).toBe("\\file.ts");
  });

  it("preserves a backslash in an encoded local file URL on POSIX", () => {
    expect(parseSessionChangeLink("file:///tmp/project/file%5Cname.ts", "/tmp/project"))
      .toEqual({ absolutePath: "/tmp/project/file\\name.ts" });
  });

  it("keeps the backend's mixed-separator traversal guard and real .git boundary", () => {
    const root = "/tmp/project";
    for (const absolutePath of ["/tmp/project/file\\..\\secret", "/tmp/project/dir/.git/config"]) {
      expect(findSessionFileTarget({ absolutePath }, "review", root)).toBeNull();
    }
    expect(findSessionFileTarget({ absolutePath: "/tmp/project/dir\\.git\\config" }, "review", root)?.path)
      .toBe("dir\\.git\\config");
  });

  it("treats an encoded Windows file URL backslash as a separator", () => {
    const root = "D:\\tmp\\project";
    const link = parseSessionChangeLink("file:///D:/tmp/project/dir%5Cname.ts", root);
    expect(link).toEqual({ absolutePath: "D:/tmp/project/dir/name.ts" });
    expect(findSessionFileTarget(link!, "review", root)?.path).toBe("dir/name.ts");
    const outside = parseSessionChangeLink("file:///D:/tmp/project/%5C..%5Coutside.ts", root);
    expect(outside && findSessionFileTarget(outside, "review", root)).toBeFalsy();
  });

  it("treats a Windows backslash as a separator, not as a filename character", () => {
    const root = "D:\\tmp\\project";
    const link = parseSessionChangeLink("file%5Cname.ts", root)!;
    expect(link.absolutePath).toBe("D:/tmp/project/file/name.ts");
    expect(findSessionFileTarget(link, "review", root)?.path).toBe("file/name.ts");
    const metadata = parseSessionChangeLink("dir%5C.git%5Cconfig", root)!;
    expect(findSessionFileTarget(metadata, "review", root)).toBeNull();
  });
});

describe("Session file targets", () => {
  it("resolves a file inside the diff root to a checkout-relative target", () => {
    const link = parseSessionChangeLink("src/new%20name.ts", "/work/repo")!;
    expect(findSessionFileTarget(link, "review", "/work/repo")).toEqual({
      sessionId: "review",
      path: "src/new name.ts",
    });
  });

  it("resolves nested paths, a trailing-slash root, and passes the line through", () => {
    const link = parseSessionChangeLink("./src/deep/file.ts:12:4", "/work/repo")!;
    expect(findSessionFileTarget(link, "review", "/work/repo/")).toEqual({
      sessionId: "review",
      path: "src/deep/file.ts",
      line: 12,
    });
  });

  it("rejects the root itself, sibling prefixes, and paths outside the root", () => {
    for (const href of ["/work/repo", "/work/repo/", "/work/repo2/x.ts", "/other/repo/x.ts", "../outside.ts"]) {
      const link = parseSessionChangeLink(href, "/work/repo")!;
      expect(findSessionFileTarget(link, "review", "/work/repo")).toBeNull();
    }
    expect(
      findSessionFileTarget(
        parseSessionChangeLink("src/file.ts", "/work/repo")!,
        "review",
        undefined,
      ),
    ).toBeNull();
  });

  it("rejects a trailing-slash directory path — there is no file to preview", () => {
    for (const href of ["src/deep/", "/work/repo/src/deep/"]) {
      const link = parseSessionChangeLink(href, "/work/repo")!;
      expect(link.absolutePath.endsWith("/")).toBe(true);
      expect(findSessionFileTarget(link, "review", "/work/repo")).toBeNull();
    }
  });

  it.each([
    ["/work/repo", "src/.git/config"],
    ["D:\\work\\repo", "src/.GIT/config"],
    ["\\\\server\\share\\repo", "src/.GiT/config"],
  ])("rejects nested Git metadata in Files and Changes for %s", (root, path) => {
    const link = parseSessionChangeLink(path, root)!;
    const nestedChanges = { ...changes, files: [{ ...changes.files[0]!, path }] };
    expect(findSessionFileTarget(link, "review", root)).toBeNull();
    expect(findSessionChangeTarget(link, nestedChanges, root)).toBeNull();
  });

  it("rejects a rename whose current path enters nested Git metadata", () => {
    const renamed = { ...changes, files: [{ ...changes.files[0]!, path: "nested/.git/config" }] };
    const link = parseSessionChangeLink("src/old%20name.ts", "/work/repo")!;
    expect(findSessionChangeTarget(link, renamed)).toBeNull();
    const oldMetadata = { ...changes, files: [{ ...changes.files[0]!, previousPath: "nested/.git/config" }] };
    const oldLink = parseSessionChangeLink("nested/.git/config", "/work/repo")!;
    expect(findSessionChangeTarget(oldLink, oldMetadata)).toBeNull();
  });

  it("applies macOS case-insensitive Git protection without hiding similar names", () => {
    const oldPlatform = document.documentElement.dataset.piguiPlatform;
    try {
      document.documentElement.dataset.piguiPlatform = "darwin";
      for (const path of [".GIT/config", "nested/.GiT/config"]) {
        const link = parseSessionChangeLink(path, "/work/repo")!;
        expect(findSessionFileTarget(link, "review", "/work/repo")).toBeNull();
      }
      const link = parseSessionChangeLink("nested/.gitignore", "/work/repo")!;
      expect(findSessionFileTarget(link, "review", "/work/repo")?.path).toBe("nested/.gitignore");
    } finally {
      if (oldPlatform === undefined) delete document.documentElement.dataset.piguiPlatform;
      else document.documentElement.dataset.piguiPlatform = oldPlatform;
    }
  });

  it("preserves case-sensitive Git metadata checks on Linux", () => {
    const oldPlatform = document.documentElement.dataset.piguiPlatform;
    try {
      document.documentElement.dataset.piguiPlatform = "linux";
      const link = parseSessionChangeLink("nested/.GIT/config", "/work/repo")!;
      expect(findSessionFileTarget(link, "review", "/work/repo")?.path).toBe("nested/.GIT/config");
    } finally {
      if (oldPlatform === undefined) delete document.documentElement.dataset.piguiPlatform;
      else document.documentElement.dataset.piguiPlatform = oldPlatform;
    }
  });

  it("rejects .git paths, which the backend refuses to read", () => {
    for (const href of [".git", ".git/config", ".git/hooks/pre-commit"]) {
      const link = parseSessionChangeLink(href, "/work/repo")!;
      expect(findSessionFileTarget(link, "review", "/work/repo")).toBeNull();
    }
  });
});
