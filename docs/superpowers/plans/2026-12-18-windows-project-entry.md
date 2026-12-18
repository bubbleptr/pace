# Windows Project Entry Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Accept Windows absolute project directories and report project selection errors instead of silently failing.

**Architecture:** Keep project registry identities as normalized slash-separated paths, preserving drive and UNC roots. Keep existing POSIX registry behavior. Catch errors at the picker boundary using the existing `window.alert` convention. Checkout and cross-component paths are separate follow-up tasks in the broader Windows design.

**Tech Stack:** TypeScript, React, Vitest, Electron IPC.

---

### Task 1: Project registry Windows paths

**Files:**
- Modify: `apps/desktop/src/entities/project/project-registry.ts`
- Test: `apps/desktop/src/entities/project/project-registry.test.ts`

- [ ] **Step 1: Add failing tests** (import `normalizeProjectPath` in the existing import):

```ts
it("registers Windows drive and UNC directories without losing their roots", () => {
  const drive = addProjectToRegistry("D:\\work\\repo\\.\\child\\..", { now: () => "2026-06-30T08:00:00.000Z" });
  const unc = addProjectToRegistry("\\\\server\\share\\team\\..\\repo", { now: () => "2026-06-30T09:00:00.000Z" });
  expect(drive.project).toMatchObject({ id: "D:/work/repo", path: "D:/work/repo", displayName: "repo" });
  expect(unc.project).toMatchObject({ id: "//server/share/repo", path: "//server/share/repo", displayName: "repo" });
  expect(getProjectRegistry()).toHaveLength(2);
  expect(addProjectToRegistry("D:/work/repo/").added).toBe(false);
});

it("preserves Windows roots and rejects relative or incomplete roots", () => {
  expect(normalizeProjectPath("D:\\\\..\\")).toBe("D:/");
  expect(normalizeProjectPath("\\\\server\\share\\..\\")).toBe("//server/share");
  expect(() => normalizeProjectPath("D:relative")).toThrow();
  expect(() => normalizeProjectPath("\\\\server")).toThrow();
  expect(normalizeProjectPath("/var/repo/../project")).toBe("/var/project");
});
```

- [ ] **Step 2: Confirm failure:** `bun run test apps/desktop/src/entities/project/project-registry.test.ts` must fail because drive/UNC paths are not handled.

- [ ] **Step 3: Implement root-aware normalization** in `normalizeProjectPath`; maintain original POSIX dot-segment processing and ensure `..` never removes the drive/share root. Canonical slash separators are necessary because existing router, registry and UI code use `/`. Use this exact structure, adjusting formatting to project style:

```ts
const candidate = path.trim().replace(/\\/g, "/");
let root: string;
let segments: string[];
if (/^[A-Za-z]:\//.test(candidate)) {
  root = `${candidate[0]!.toUpperCase()}:/`;
  segments = candidate.slice(3).split("/");
} else if (candidate.startsWith("//")) {
  const parts = candidate.slice(2).split("/");
  const [host, share, ...rest] = parts;
  if (!host || !share || [".", ".."].includes(host) || [".", ".."].includes(share)) {
    throw new Error("Project path must be an absolute local path.");
  }
  root = `//${host}/${share}`;
  segments = rest;
} else if (candidate.startsWith("/")) {
  root = "/";
  segments = candidate.slice(1).split("/");
} else {
  throw new Error("Project path must be an absolute local path.");
}
const normalizedParts: string[] = [];
for (const part of segments) {
  if (!part || part === ".") continue;
  if (part === "..") normalizedParts.pop();
  else normalizedParts.push(part);
}
if (!normalizedParts.length) return root;
return `${root.endsWith("/") ? root : `${root}/`}${normalizedParts.join("/")}`;
```

Adjust `basename` to return a nonempty label for drive roots and UNC shares; preserve `/` as `/`. Add tests for drive roots, UNC roots, registry reload, case-insensitive Windows duplicate paths, paths with spaces, and POSIX compatibility. Windows duplicate comparison must not case-fold POSIX identities or corrupt stored project IDs.

- [ ] **Step 4: Run** `bun run test apps/desktop/src/entities/project/project-registry.test.ts` and confirm all pass. Check that the Windows test runs on the host without filesystem access.

### Task 2: Visible picker errors and UI regression

**Files:**
- Modify: `apps/desktop/src/widgets/app-frame/app-frame.tsx`
- Test: `apps/desktop/src/widgets/app-frame/app-frame.test.tsx`

- [ ] **Step 1: Add failing UI tests** using the existing `uses the native directory picker` setup. Mock `window.pace.invoke` to return `"D:\\work\\repo"`; click `Add Project` and assert `getProjectHeaderButton(projectGroup, "repo")` exists and `getSessionDraft()?.projectId` is `"D:/work/repo"`. A second test makes the invocation reject `new Error("picker failed")`, spies on `window.alert`, clicks the button, and asserts `window.alert` receives `"picker failed"`. A third test returns `null` and asserts the alert is not called.

- [ ] **Step 2: Run** `bun run test apps/desktop/src/widgets/app-frame/app-frame.test.tsx -t "Project"` and confirm the new error test fails for the expected unhandled error before implementation.

- [ ] **Step 3: In `AddProjectButton.chooseProject`, add a catch before its existing finally**:

```ts
} catch (error) {
  window.alert(error instanceof Error ? error.message : "Pace could not add the Project.");
} finally {
```

This catches both picker rejection and `onAddProject` registry exceptions; `null` remains cancellation.

- [ ] **Step 4: Run** `bun run test apps/desktop/src/entities/project/project-registry.test.ts apps/desktop/src/widgets/app-frame/app-frame.test.tsx`. Report the pre-existing CRLF/LF test failure separately if it persists. Run the targeted new tests separately to show their result.

### Task 3: Review and follow-up

- [ ] **Step 1:** Review path identity, root, UNC, case and UI error behavior against `docs/superpowers/specs/2026-12-18-windows-compatibility-design.md`; do not touch the user’s installed app or data.
- [ ] **Step 2:** Run `bun run typecheck` and `bun run lint`; report dependency-version and unrelated baseline failures honestly.
- [ ] **Step 3:** Continue with separate plans for Checkout, Git/links, terminal, and the other design sections. Do not claim full Windows compatibility from this entry fix alone. Do not package or push.
