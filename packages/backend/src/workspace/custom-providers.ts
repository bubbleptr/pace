// Custom provider management for Settings — CRUD for user-defined providers
// in Pi's models.json. Pace owns only entries it marked with __paceManaged;
// every other provider/model in the file (including hand-written ones and
// Pi's own overrides) is preserved verbatim.

import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import {
  customProviderKeyHint,
  isCustomProviderApiFormat,
  type CustomProviderListItem,
  type CustomProviderModel,
  type CustomProviderReport,
  type CustomProviderUpsertInput,
} from "@pace/core";

const MANAGED_FLAG = "__paceManaged";

type AnyRecord = Record<string, unknown>;

function isRecord(value: unknown): value is AnyRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined;
}

/** The subset of a provider entry we render in Settings. */
type StoredProvider = AnyRecord & {
  name?: string;
  baseUrl?: string;
  api?: string;
  apiKey?: string;
  models?: unknown;
};

export type CustomProvidersService = {
  list(): Promise<CustomProviderReport>;
  upsert(input: CustomProviderUpsertInput): Promise<CustomProviderReport>;
  remove(id: string): Promise<CustomProviderReport>;
};

export type CustomProvidersServiceOptions = {
  agentDir: string;
};

function stripJsonComments(raw: string): string {
  return raw
    .replace(/^\uFEFF/, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|\s)\/\/.*$/gm, "$1");
}

function toModels(value: unknown): CustomProviderModel[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (!isRecord(entry)) return [];
    const id = nonEmptyString(entry.id);
    if (!id) return [];
    const model: CustomProviderModel = { id };
    const name = nonEmptyString(entry.name);
    if (name) model.name = name;
    if (typeof entry.contextWindow === "number") model.contextWindow = entry.contextWindow;
    if (typeof entry.maxTokens === "number") model.maxTokens = entry.maxTokens;
    if (typeof entry.reasoning === "boolean") model.reasoning = entry.reasoning;
    // Pi reads `input` from each model entry; `["text"]` (its default) makes
    // it strip ImageContent from the request. Only report vision models here.
    if (Array.isArray(entry.input) && entry.input.includes("image")) {
      model.supportsImages = true;
    }
    return [model];
  });
}

function toListItem(
  id: string,
  provider: StoredProvider,
  configPath: string,
): CustomProviderListItem {
  const apiKey = typeof provider.apiKey === "string" ? provider.apiKey : "";
  return {
    id,
    name: nonEmptyString(provider.name) ?? id,
    baseUrl: nonEmptyString(provider.baseUrl) ?? "",
    apiFormat: isCustomProviderApiFormat(provider.api)
      ? provider.api
      : "openai-completions",
    models: toModels(provider.models),
    keyHint: customProviderKeyHint(apiKey),
    source: configPath,
  };
}

/** Validate user input before it reaches models.json (Pi validates on load). */
function validateInput(input: CustomProviderUpsertInput): string | undefined {
  if (!nonEmptyString(input.id) || !/^[A-Za-z0-9._-]+$/.test(input.id.trim())) {
    return "Provider id must use letters, digits, dots, dashes or underscores.";
  }
  if (!nonEmptyString(input.name)) return "Display name is required.";
  if (!nonEmptyString(input.baseUrl)) return "Base URL is required.";
  try {
    const url = new URL(input.baseUrl.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return "Base URL must use http or https.";
    }
  } catch {
    return "Base URL is not a valid URL.";
  }
  if (!isCustomProviderApiFormat(input.apiFormat)) return "Unsupported API format.";
  if (typeof input.apiKey !== "string") return "API key must be a string.";
  if (!Array.isArray(input.models) || input.models.length === 0) {
    return "At least one model is required.";
  }
  for (const model of input.models) {
    if (!model || !nonEmptyString(model.id)) return "Every model needs an id.";
  }
  return undefined;
}

export function createCustomProvidersService(
  options: CustomProvidersServiceOptions,
): CustomProvidersService {
  const configPath = join(options.agentDir, "models.json");

  /** Read the full models.json once, preserving top-level metadata. */
  async function load(): Promise<{
    parsed: AnyRecord;
    providers: AnyRecord;
    errors: string[];
  }> {
    let raw: string;
    try {
      raw = await readFile(configPath, "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        return { parsed: {}, providers: {}, errors: [] };
      }
      return { parsed: {}, providers: {}, errors: [`Failed to read models.json: ${String(error)}`] };
    }
    if (!raw.trim()) return { parsed: {}, providers: {}, errors: [] };

    let parsed: unknown;
    try {
      parsed = JSON.parse(stripJsonComments(raw));
    } catch (error) {
      return { parsed: {}, providers: {}, errors: [`Failed to parse models.json: ${String(error)}`] };
    }
    if (!isRecord(parsed)) {
      return { parsed: {}, providers: {}, errors: ["models.json must be a JSON object."] };
    }
    const providers = isRecord(parsed.providers) ? parsed.providers : {};
    return { parsed, providers, errors: [] };
  }

  async function write(providers: AnyRecord, parsed: AnyRecord): Promise<string | undefined> {
    try {
      await mkdir(dirname(configPath), { recursive: true });
      const meta = Object.fromEntries(
        Object.entries(parsed).filter(([key]) => key !== "providers"),
      );
      const output = { ...meta, providers };
      const tempPath = `${configPath}.${process.pid}.tmp`;
      await writeFile(tempPath, JSON.stringify(output, null, 2), "utf8");
      await rename(tempPath, configPath);
      return undefined;
    } catch (error) {
      return `Failed to write models.json: ${String(error)}`;
    }
  }

  function reportFrom(providers: AnyRecord, errors: string[]): CustomProviderReport {
    const items: CustomProviderListItem[] = [];
    for (const [id, value] of Object.entries(providers)) {
      if (!isRecord(value) || value[MANAGED_FLAG] !== true) continue;
      items.push(toListItem(id, value as StoredProvider, configPath));
    }
    return { configPath, providers: items, errors };
  }

  return {
    async list() {
      const { providers, errors } = await load();
      return reportFrom(providers, errors);
    },

    async upsert(input) {
      const invalid = validateInput(input);
      if (invalid) {
        const { providers, errors } = await load();
        return reportFrom(providers, [...errors, invalid]);
      }

      const { parsed, providers, errors } = await load();
      if (errors.length) return { configPath, providers: [], errors };

      const next = { ...providers };
      const previousId = nonEmptyString(input.previousId);
      if (previousId && previousId !== input.id) {
        const previous = next[previousId];
        if (!isRecord(previous) || previous[MANAGED_FLAG] !== true) {
          const current = await load();
          return reportFrom(current.providers, [
            ...current.errors,
            "The provider being renamed is not managed by Pace.",
          ]);
        }
        delete next[previousId];
      }

      const current = next[input.id];
      const existing: AnyRecord = isRecord(current) ? current : {};
      const entry: AnyRecord = {
        ...existing,
        [MANAGED_FLAG]: true,
        name: input.name.trim(),
        baseUrl: input.baseUrl.trim(),
        api: input.apiFormat,
        apiKey: input.apiKey,
        authHeader: true,
        models: input.models.map((model) => {
          const modelEntry: AnyRecord = { id: model.id.trim() };
          if (model.name?.trim()) modelEntry.name = model.name.trim();
          if (typeof model.contextWindow === "number" && model.contextWindow > 0) {
            modelEntry.contextWindow = model.contextWindow;
          }
          if (typeof model.maxTokens === "number" && model.maxTokens > 0) {
            modelEntry.maxTokens = model.maxTokens;
          }
          if (typeof model.reasoning === "boolean") modelEntry.reasoning = model.reasoning;
          // Pi's models.json schema defaults `input` to ["text"], which makes
          // Pi replace every attached image with a text placeholder before
          // calling the provider. Opt vision models in explicitly.
          if (model.supportsImages) modelEntry.input = ["text", "image"];
          return modelEntry;
        }),
      };
      next[input.id] = entry;

      const writeError = await write(next, parsed);
      if (writeError) return reportFrom(providers, [...errors, writeError]);
      return reportFrom(next, errors);
    },

    async remove(id) {
      const { parsed, providers, errors } = await load();
      if (errors.length) return { configPath, providers: [], errors };
      const target = providers[id];
      if (!isRecord(target) || target[MANAGED_FLAG] !== true) {
        return reportFrom(providers, [
          ...errors,
          "Only Pace-managed custom providers can be removed here.",
        ]);
      }
      const next = { ...providers };
      delete next[id];
      const writeError = await write(next, parsed);
      if (writeError) return reportFrom(providers, [...errors, writeError]);
      return reportFrom(next, errors);
    },
  };
}
