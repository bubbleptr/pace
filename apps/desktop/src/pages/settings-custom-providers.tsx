import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckboxList, CheckboxListItem } from "@astryxdesign/core/CheckboxList";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { MoreMenu } from "@astryxdesign/core/MoreMenu";
import { Selector, SelectorOption } from "@astryxdesign/core/Selector";
import { TextInput } from "@astryxdesign/core/TextInput";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { Heading, Text } from "@astryxdesign/core/Text";
import { MoreHorizontal } from "@/shared/ui/icons";
import { invoke } from "@/shared/runtime";
import { useTranslation } from "@/shared/i18n";
import { providerAuthStatusQueryKey } from "@/entities/session/use-provider-auth-status";
import {
  CUSTOM_PROVIDER_API_FORMATS,
  type CustomProviderApiFormat,
  type CustomProviderListItem,
  type CustomProviderModel,
  type CustomProviderReport,
  type CustomProviderUpsertInput,
} from "@pace/core";

export const customProvidersQueryKey = ["custom-providers"] as const;

const API_FORMAT_LABELS: Record<CustomProviderApiFormat, string> = {
  "openai-completions": "OpenAI Completions (/v1/chat/completions)",
  "openai-responses": "OpenAI Responses (/v1/responses)",
  "anthropic-messages": "Anthropic Messages (/v1/messages)",
};

type FormState = {
  id: string;
  name: string;
  baseUrl: string;
  apiFormat: CustomProviderApiFormat;
  apiKey: string;
  modelsText: string;
  /** Model ids whose models.json `input` should include "image". */
  imageModels: string[];
};

function emptyForm(): FormState {
  return {
    id: "",
    name: "",
    baseUrl: "",
    apiFormat: "openai-completions",
    apiKey: "",
    modelsText: "",
    imageModels: [],
  };
}

/** Legacy text marker, still read so old drafts keep their declaration. */
const IMAGE_INPUT_MARKERS = new Set(["image", "vision"]);

export function formFrom(item: CustomProviderListItem): FormState {
  return {
    id: item.id,
    name: item.name,
    baseUrl: item.baseUrl,
    apiFormat: item.apiFormat,
    apiKey: "",
    modelsText: item.models
      .map((model) =>
        [model.id, model.name ?? "", model.contextWindow ?? ""]
          .join("|")
          .replace(/\|+$/, ""),
      )
      .join("\n"),
    imageModels: item.models
      .filter((model) => model.supportsImages)
      .map((model) => model.id),
  };
}

/** Parse "id|name|contextWindow" lines, then apply the image-input multi-select. */
export function parseModels(
  text: string,
  imageModels: readonly string[] = [],
): CustomProviderModel[] {
  const selected = new Set(imageModels);
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [id, name, contextWindow, modality] = line
        .split("|")
        .map((part) => part?.trim());
      const model: CustomProviderModel = { id: id ?? "" };
      if (name) model.name = name;
      const window = Number(contextWindow);
      if (Number.isFinite(window) && window > 0) model.contextWindow = window;
      // The checkbox list is the source of truth; a 4th-column marker left
      // over in an old draft still counts so editing never silently drops it.
      if (
        selected.has(model.id) ||
        (modality && IMAGE_INPUT_MARKERS.has(modality.toLowerCase()))
      ) {
        model.supportsImages = true;
      }
      return model;
    });
}

function ProviderForm({
  initial,
  onCancel,
  onSaved,
}: {
  initial: FormState;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const [form, setForm] = useState<FormState>(initial);
  const [error, setError] = useState<string | null>(null);
  const isEdit = Boolean(initial.id && initial.name);
  // The image-input multi-select mirrors the model lines above it.
  const modelIds = [...new Set(parseModels(form.modelsText).map((model) => model.id))];
  const selectedImageModels = form.imageModels.filter((id) => modelIds.includes(id));

  const saveMutation = useMutation({
    mutationFn: () => {
      const input: CustomProviderUpsertInput = {
        id: form.id.trim(),
        name: form.name.trim(),
        baseUrl: form.baseUrl.trim(),
        apiFormat: form.apiFormat,
        apiKey: form.apiKey,
        models: parseModels(form.modelsText, form.imageModels),
        ...(isEdit ? { previousId: initial.id } : {}),
      };
      return invoke<CustomProviderReport>("upsert_custom_provider", { input });
    },
    onSuccess: (report) => {
      const problem = report.errors.find((entry) => entry.length > 0);
      if (problem) {
        setError(problem);
        return;
      }
      void queryClient.invalidateQueries({ queryKey: customProvidersQueryKey });
      void queryClient.invalidateQueries({ queryKey: providerAuthStatusQueryKey });
      setError(null);
      onSaved();
    },
    onError: (err) => setError(err instanceof Error ? err.message : String(err)),
  });

  const update = (patch: Partial<FormState>) => setForm((current) => ({ ...current, ...patch }));

  return (
    <Card data-testid="custom-provider-form">
      <VStack gap={3} style={{ marginBlockStart: "var(--spacing-2)" }}>
        <Heading level={4}>
          {isEdit ? t("Edit custom provider") : t("New custom provider")}
        </Heading>
        <HStack gap={3} wrap="wrap">
          <TextInput
            label={t("Provider ID")}
            placeholder="my-proxy"
            value={form.id}
            onChange={(id) => update({ id })}
            isDisabled={isEdit}
          />
          <TextInput
            label={t("Display name")}
            placeholder="My Proxy"
            value={form.name}
            onChange={(name) => update({ name })}
          />
        </HStack>
        <TextInput
          label={t("Base URL")}
          placeholder="https://api.example.com/v1"
          value={form.baseUrl}
          onChange={(baseUrl) => update({ baseUrl })}
          width="100%"
        />
        <Selector
          label={t("API format")}
          value={form.apiFormat}
          onChange={(value) => update({ apiFormat: value as CustomProviderApiFormat })}
          options={CUSTOM_PROVIDER_API_FORMATS.map((format) => ({
            value: format,
            label: t(API_FORMAT_LABELS[format]),
          }))}
          renderOption={(option) => <SelectorOption label={option.label} />}
        />
        <TextInput
          label={isEdit ? t("API key (leave blank to keep current)") : t("API key")}
          placeholder="sk-…"
          type="password"
          value={form.apiKey}
          onChange={(apiKey) => update({ apiKey })}
          width="100%"
        />
        <Text as="p" type="supporting">
          {t("One model per line:")} <code>id | display name | context window</code>.
        </Text>
        <textarea
          aria-label={t("Models")}
          value={form.modelsText}
          onChange={(event) => update({ modelsText: event.target.value })}
          rows={3}
          placeholder={"gpt-4o | GPT-4o | 128000\nclaude-sonnet-4 | Sonnet | 200000"}
          style={{ width: "100%", fontFamily: "monospace" }}
        />
        {modelIds.length > 0 ? (
          <CheckboxList
            label={t("Image input (input)")}
            description={t(
              "Select every model that can read attached images. Selected models get input: [text, image] in models.json.",
            )}
            value={selectedImageModels}
            onChange={(values) => update({ imageModels: values })}
            data-testid="custom-provider-image-input"
          >
            {modelIds.map((id) => (
              <CheckboxListItem key={id} value={id} label={id} />
            ))}
          </CheckboxList>
        ) : null}
        {error ? (
          <Text as="p" type="supporting" role="alert" style={{ color: "var(--danger)" }}>
            {error}
          </Text>
        ) : null}
        <HStack gap={2}>
          <Button
            variant="primary"
            label={isEdit ? t("Save changes") : t("Add provider")}
            isDisabled={saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
          />
          <Button variant="ghost" label={t("Cancel")} onClick={onCancel} />
        </HStack>
      </VStack>
    </Card>
  );
}

function CustomProviderCard({
  provider,
  onEdit,
  onSaved,
}: {
  provider: CustomProviderListItem;
  onEdit: () => void;
  onSaved: () => void;
}) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const removeMutation = useMutation({
    mutationFn: () =>
      invoke<CustomProviderReport>("remove_custom_provider", {
        providerId: provider.id,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: customProvidersQueryKey });
      void queryClient.invalidateQueries({ queryKey: providerAuthStatusQueryKey });
      onSaved();
    },
  });

  return (
    <Card data-testid={`custom-provider-${provider.id}`}>
      <HStack gap={2} hAlign="between" vAlign="center">
        <VStack gap={0.5}>
          <Heading level={4}>{provider.name}</Heading>
          <Text as="p" type="supporting">
            {provider.id} · {t(API_FORMAT_LABELS[provider.apiFormat] ?? provider.apiFormat)}
          </Text>
          <Text as="p" type="supporting">
            {provider.baseUrl}
          </Text>
          <Text as="p" type="supporting">
            {t("Key: {hint} · {count} model(s)", {
              hint: provider.keyHint ?? t("not set"),
              count: provider.models.length,
            })}
          </Text>
          <Text as="p" type="supporting">
            {t("{count} model(s) accept images", {
              count: provider.models.filter((model) => model.supportsImages).length,
            })}
          </Text>
        </VStack>
        <MoreMenu
          icon={<MoreHorizontal aria-hidden="true" />}
          label={t("{label} actions", { label: provider.name })}
          size="sm"
          variant="ghost"
          isDisabled={removeMutation.isPending}
          items={[
            { label: t("Edit…"), onClick: onEdit },
            {
              label: t("Remove…"),
              onClick: () => {
                if (
                  window.confirm(
                    t('Remove custom provider "{name}"?', { name: provider.name }),
                  )
                ) {
                  removeMutation.mutate();
                }
              },
            },
          ]}
        />
      </HStack>
    </Card>
  );
}

export function CustomProvidersSection() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const [editing, setEditing] = useState<CustomProviderListItem | "new" | null>(null);
  const query = useQuery({
    queryKey: customProvidersQueryKey,
    queryFn: () => invoke<CustomProviderReport>("list_custom_providers"),
    retry: false,
  });

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: providerAuthStatusQueryKey });
  };
  const closeForm = () => setEditing(null);

  return (
    <VStack gap={3}>
      <HStack gap={2} hAlign="between" vAlign="center">
        <div>
          <Heading level={3}>{t("Custom providers")}</Heading>
          <Text as="p" type="supporting">
            {t("Connect any OpenAI-compatible or Anthropic-style API. Saved to")}{" "}
            <code>models.json</code>.
          </Text>
        </div>
        {editing === null ? (
          <Button
            variant="secondary"
            label={t("Add provider")}
            onClick={() => setEditing("new")}
          />
        ) : null}
      </HStack>

      {query.isError ? (
        <Text as="p" type="supporting" role="alert" style={{ color: "var(--danger)" }}>
          {t("Could not load custom providers.")}
        </Text>
      ) : null}

      {editing === "new" ? (
        <ProviderForm initial={emptyForm()} onCancel={closeForm} onSaved={closeForm} />
      ) : null}
      {editing && editing !== "new" ? (
        <ProviderForm
          initial={formFrom(editing)}
          onCancel={closeForm}
          onSaved={closeForm}
        />
      ) : null}

      {(query.data?.providers ?? []).map((provider) =>
        editing === provider ? null : (
          <CustomProviderCard
            key={provider.id}
            provider={provider}
            onEdit={() => setEditing(provider)}
            onSaved={refresh}
          />
        ),
      )}

      {query.data?.errors.map((message, index) => (
        <Text key={index} as="p" type="supporting" role="alert" style={{ color: "var(--danger)" }}>
          {message}
        </Text>
      ))}
    </VStack>
  );
}
