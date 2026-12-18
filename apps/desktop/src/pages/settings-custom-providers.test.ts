import { describe, expect, it } from "vitest";
import type { CustomProviderListItem } from "@pace/core";
import { formFrom, parseModels } from "./settings-custom-providers";

function item(models: CustomProviderListItem["models"]): CustomProviderListItem {
  return {
    id: "my-proxy",
    name: "My Proxy",
    baseUrl: "https://api.example.com/v1",
    apiFormat: "openai-completions",
    models,
    source: "/agent/models.json",
  };
}

describe("custom provider model lines", () => {
  it("applies the image-input multi-select to the selected models", () => {
    expect(
      parseModels("gpt-4o | GPT-4o | 128000\nplain | Plain | 32000", ["gpt-4o"]),
    ).toEqual([
      { id: "gpt-4o", name: "GPT-4o", contextWindow: 128000, supportsImages: true },
      { id: "plain", name: "Plain", contextWindow: 32000 },
    ]);
  });

  it("supports selecting several models at once", () => {
    const models = parseModels("vision-a\nvision-b\nplain", ["vision-a", "vision-b"]);
    expect(models.map((model) => model.supportsImages)).toEqual([true, true, undefined]);
  });

  it("still reads a legacy fourth-column marker in an old draft", () => {
    expect(parseModels("vision-model | | | vision")).toEqual([
      { id: "vision-model", supportsImages: true },
    ]);
  });

  it("ignores selections whose model line was removed", () => {
    expect(parseModels("plain", ["deleted-model"])).toEqual([{ id: "plain" }]);
  });

  it("round-trips a vision model through the edit form", () => {
    const original = item([
      { id: "gpt-4o", name: "GPT-4o", contextWindow: 128000, supportsImages: true },
      { id: "plain" },
    ]);
    const form = formFrom(original);
    expect(form.modelsText).toBe("gpt-4o|GPT-4o|128000\nplain");
    expect(form.imageModels).toEqual(["gpt-4o"]);
    expect(parseModels(form.modelsText, form.imageModels)).toEqual(original.models);
  });

  it("has no selections when no model accepts images", () => {
    expect(formFrom(item([{ id: "plain", name: "Plain" }]))).toMatchObject({
      modelsText: "plain|Plain",
      imageModels: [],
    });
  });
});
