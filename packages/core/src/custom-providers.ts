// Custom provider contracts for Pace Settings.
//
// A custom provider is a user-defined entry in Pi's models.json: it carries
// its own base URL, wire API format, API key and model list. Pace never
// imports the Pi engine in the renderer; these types mirror the subset of
// models.json that the Settings UI edits, keeping raw keys out of status
// reports (only a masked hint is ever sent to the renderer).

/** Wire formats exposed in Settings. Mirrors pi-ai's common `api` values. */
export const CUSTOM_PROVIDER_API_FORMATS = [
  "openai-completions",
  "openai-responses",
  "anthropic-messages",
] as const;

export type CustomProviderApiFormat = (typeof CUSTOM_PROVIDER_API_FORMATS)[number];

export function isCustomProviderApiFormat(
  value: unknown,
): value is CustomProviderApiFormat {
  return (
    typeof value === "string" &&
    (CUSTOM_PROVIDER_API_FORMATS as readonly string[]).includes(value)
  );
}

/** One model declared inside a custom provider's models.json entry. */
export type CustomProviderModel = {
  id: string;
  name?: string;
  contextWindow?: number;
  maxTokens?: number;
  reasoning?: boolean;
  /**
   * Declare `input: ["text", "image"]` in models.json. Without it Pi defaults
   * the model to text-only and downgrades attached images to a text
   * placeholder before the request reaches the provider.
   */
  supportsImages?: boolean;
};

/** Full editable configuration for one custom provider. */
export type CustomProviderConfig = {
  /** Stable models.json provider id, e.g. "my-proxy". */
  id: string;
  name: string;
  baseUrl: string;
  apiFormat: CustomProviderApiFormat;
  /** Literal API key. Sent to the renderer only for editing an existing entry. */
  apiKey: string;
  models: CustomProviderModel[];
};

/** The same config as shown in a list: the key is masked. */
export type CustomProviderListItem = Omit<CustomProviderConfig, "apiKey"> & {
  keyHint?: string;
  /** models.json file that stores this provider. */
  source: string;
};

export type CustomProviderReport = {
  configPath: string;
  providers: CustomProviderListItem[];
  errors: string[];
};

export type CustomProviderUpsertInput = {
  id: string;
  name: string;
  baseUrl: string;
  apiFormat: CustomProviderApiFormat;
  apiKey: string;
  /** When renaming an existing provider, its previous id. */
  previousId?: string;
  models: CustomProviderModel[];
};

function maskKey(key: string): string {
  const trimmed = key.trim();
  if (!trimmed) return "";
  if (trimmed.length <= 4) return "••••";
  return `…${trimmed.slice(-4)}`;
}

/** Masked hint for status lists; never exposes more than the last 4 chars. */
export function customProviderKeyHint(key: string): string | undefined {
  return key ? maskKey(key) : undefined;
}
