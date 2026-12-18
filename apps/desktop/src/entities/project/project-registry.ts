export type ProjectRegistryEntry = {
  id: string;
  path: string;
  displayName: string;
  addedAt: string;
};

export type AddProjectResult = {
  added: boolean;
  project: ProjectRegistryEntry;
};

export type AddProjectOptions = {
  now?: () => string;
};

const storageKey = "pigui.projectRegistry.v1";
const registryChangedEvent = "pigui:project-registry-changed";

function nowIso() {
  return new Date().toISOString();
}

function getStorage() {
  if (typeof window === "undefined") {
    return null;
  }

  return window.localStorage;
}

export function normalizeProjectPath(path: string) {
  const candidate = path.trim().replace(/\\/g, "/");

  let root: string;
  let remainder: string;
  const drive = /^([a-zA-Z]):\//.exec(candidate);
  const hostPlatform = (typeof window === "undefined" ? undefined : window.pace?.platform)
    ?? (typeof document === "undefined" ? undefined : document.documentElement?.dataset.piguiPlatform);
  // An ambiguous // prefix is UNC only when Electron identifies a Windows host.
  const isWindowsHost = hostPlatform === "win32";

  if (drive) {
    root = `${drive[1].toUpperCase()}:/`;
    remainder = candidate.slice(3);
  } else if (candidate.startsWith("//") && isWindowsHost) {
    const unc = /^\/\/([^/]+)\/([^/]+)(?:\/|$)/.exec(candidate);
    if (!unc || [unc[1], unc[2]].some((part) => part === "." || part === "..")) {
      throw new Error("Project path must be an absolute local path.");
    }
    root = `//${unc[1]}/${unc[2]}`;
    remainder = candidate.slice(unc[0].length);
  } else if (candidate.startsWith("/")) {
    root = "/";
    remainder = candidate.slice(1);
  } else {
    throw new Error("Project path must be an absolute local path.");
  }

  const normalizedParts: string[] = [];

  for (const part of remainder.split("/")) {
    if (!part) {
      continue;
    }
    if (part === ".") {
      continue;
    }

    if (part === "..") {
      normalizedParts.pop();
      continue;
    }

    normalizedParts.push(part);
  }

  return root + (normalizedParts.length ? `${root.endsWith("/") ? "" : "/"}${normalizedParts.join("/")}` : "");
}

function projectPathKey(path: string) {
  const normalized = normalizeProjectPath(path);
  return /^[a-zA-Z]:\//.test(normalized) || normalized.startsWith("//")
    ? normalized.toLowerCase()
    : normalized;
}

function basename(path: string) {
  const normalized = normalizeProjectPath(path);

  if (normalized === "/" || /^[A-Z]:\/$/.test(normalized)) {
    return normalized;
  }

  return normalized.slice(normalized.lastIndexOf("/") + 1);
}

function sortProjects(projects: ProjectRegistryEntry[]) {
  return [...projects].sort((left, right) => right.addedAt.localeCompare(left.addedAt));
}

function readStoredRegistry(): unknown[] {
  try {
    const parsed: unknown = JSON.parse(getStorage()?.getItem(storageKey) ?? "null");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function legacyProjectId(path: string) {
  const parts: string[] = [];
  for (const part of path.trim().replace(/\\/g, "/").split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") parts.pop();
    else parts.push(part);
  }
  return `/${parts.join("/")}`;
}

function parseProject(value: unknown): ProjectRegistryEntry | null {
  if (!value || typeof value !== "object") {
    return null;
  }
  const project = value as ProjectRegistryEntry & { pathFormat?: string };
  if (
    typeof project.id !== "string" ||
    typeof project.path !== "string" ||
    typeof project.displayName !== "string" ||
    typeof project.addedAt !== "string"
  ) {
    return null;
  }
  const { pathFormat, ...entry } = project;
  if (pathFormat === undefined && project.path.trim().replace(/\\/g, "/").startsWith("//")) {
    const path = legacyProjectId(project.path);
    return { ...entry, id: path, path };
  }
  try {
    const path = normalizeProjectPath(project.path);
    const id = path.startsWith("//")
      ? pathFormat === "windows-unc-v1" ? project.id : legacyProjectId(project.path)
      : path.startsWith("/") ? path : project.id;
    return { ...entry, id, path };
  } catch {
    return null;
  }
}

function parseRegistry(stored: unknown[]): ProjectRegistryEntry[] {
  const seen = new Set<string>();
  const projects: ProjectRegistryEntry[] = [];
  for (const value of stored) {
    const project = parseProject(value);
    if (!project) continue;
    if (seen.has(project.id)) continue;
    seen.add(project.id);
    projects.push(project);
  }
  return sortProjects(projects);
}

function writeRegistry(projects: unknown[]) {
  const storage = getStorage();

  if (!storage) {
    return;
  }

  storage.setItem(storageKey, JSON.stringify(projects));
}

function emitRegistryChanged(projectId: string | null) {
  if (typeof window === "undefined") {
    return;
  }

  window.dispatchEvent(
    new CustomEvent(registryChangedEvent, { detail: { projectId } }),
  );
}

export function getProjectRegistry() {
  return parseRegistry(readStoredRegistry());
}

function findStoredProjectIndex(stored: unknown[], projectId: string) {
  const candidates = stored.flatMap((value, index) => {
    const project = parseProject(value);
    return project ? [{ project, storedId: (value as ProjectRegistryEntry).id, index }] : [];
  });
  const projected = candidates.filter(({ project }) => project.id === projectId);
  // parseRegistry shows the first stored entry for a projected ID.
  if (projected.length) return projected[0].index;

  const aliases = candidates.filter(({ storedId }) => storedId === projectId);
  if (aliases.length) return aliases.length === 1 ? aliases[0].index : -1;

  let path: string;
  try {
    path = normalizeProjectPath(projectId);
  } catch {
    return -1;
  }
  // A case-folded match is not proof of identity on a case-sensitive volume.
  const paths = candidates.filter(({ project }) => project.path === path);
  return paths.length === 1 ? paths[0].index : -1;
}

export function getProjectFromRegistry(projectId: string) {
  const stored = readStoredRegistry();
  const index = findStoredProjectIndex(stored, projectId);
  return index === -1 ? null : parseProject(stored[index]);
}

export function addProjectToRegistry(
  path: string,
  options: AddProjectOptions = {},
): AddProjectResult {
  const normalizedPath = normalizeProjectPath(path);
  const stored = readStoredRegistry();
  const projects = stored.map(parseProject).filter((project) => project !== null);
  const pathKey = projectPathKey(normalizedPath);
  const idConflict = projects.some((project) => {
    try {
      return projectPathKey(project.id) === pathKey && projectPathKey(project.path) !== pathKey;
    } catch {
      return false;
    }
  });
  if (idConflict) {
    throw new Error("Project ID already belongs to another path.");
  }
  const existingProject = projects.find((project) => project.path === normalizedPath);
  if (!existingProject && projects.some((project) => projectPathKey(project.path) === pathKey)) {
    throw new Error("Cannot verify Project path casing.");
  }

  if (existingProject) {
    // The sidebar exposes the first record with this exact projected ID.
    const visibleProject = projects.find((project) => project.id === existingProject.id);
    if (!visibleProject || visibleProject.path !== normalizedPath) {
      throw new Error("Project ID already belongs to another path.");
    }
    emitRegistryChanged(visibleProject.id);

    return {
      added: false,
      project: visibleProject,
    };
  }

  const project: ProjectRegistryEntry = {
    id: normalizedPath,
    path: normalizedPath,
    displayName: basename(normalizedPath),
    addedAt: (options.now ?? nowIso)(),
  };

  const storedProject = normalizedPath.startsWith("//")
    ? { ...project, pathFormat: "windows-unc-v1" }
    : project;
  writeRegistry([...stored, storedProject]);
  emitRegistryChanged(project.id);

  return {
    added: true,
    project,
  };
}

export function removeProjectFromRegistry(projectId: string) {
  const stored = readStoredRegistry();
  const index = findStoredProjectIndex(stored, projectId);
  if (index === -1) return;
  const existingProject = parseProject(stored[index]);
  if (!existingProject) return;
  const pathKey = projectPathKey(existingProject.path);
  const conflicts = stored.some((value, candidateIndex) => {
    if (candidateIndex === index) return false;
    const candidate = parseProject(value);
    return candidate !== null && candidate.id === existingProject.id && projectPathKey(candidate.path) !== pathKey;
  });
  if (conflicts) {
    throw new Error("Cannot remove Project: its ID is shared by another path.");
  }
  const duplicate = stored.some((value, candidateIndex) =>
    candidateIndex !== index && parseProject(value)?.id === existingProject.id,
  );
  if (duplicate) {
    throw new Error("Cannot remove Project: its ID is shared by multiple records.");
  }
  stored.splice(index, 1);
  writeRegistry(stored);
  emitRegistryChanged(existingProject.id);
}

export function renameProjectInRegistry(projectId: string, displayName: string) {
  const nextDisplayName = displayName.trim();

  if (!nextDisplayName) {
    return null;
  }

  const stored = readStoredRegistry();
  const index = findStoredProjectIndex(stored, projectId);
  if (index === -1) {
    return null;
  }

  const project = parseProject(stored[index]);
  if (!project) {
    return null;
  }
  const renamedProject = { ...project, displayName: nextDisplayName };
  // Keep the original persisted path and all other records untouched.
  stored[index] = { ...(stored[index] as ProjectRegistryEntry), displayName: nextDisplayName };
  writeRegistry(stored);
  emitRegistryChanged(renamedProject.id);

  return renamedProject;
}

export function subscribeProjectRegistry(listener: () => void) {
  if (typeof window === "undefined") {
    return () => {};
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key === storageKey) {
      listener();
    }
  };

  window.addEventListener(registryChangedEvent, listener);
  window.addEventListener("storage", handleStorage);

  return () => {
    window.removeEventListener(registryChangedEvent, listener);
    window.removeEventListener("storage", handleStorage);
  };
}
