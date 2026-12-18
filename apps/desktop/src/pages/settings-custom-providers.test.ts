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
  it("reads the fourth column as an image-input declaration", () => {
    expect(
      parseModels("gpt-4o | GPT-4o | 128000 | image\nplain | Plain | 32000"),
    ).toEqual([
      { id: "gpt-4o", name: "GPT-4o", contextWindow: 128000, supportsImages: true },
      { id: "plain", name: "Plain", contextWindow: 32000 },
    ]);
  });

  it("accepts the vision alias and keeps empty columns aligned", () => {
    expect(parseModels("vision-model | | | vision")).toEqual([
      { id: "vision-model", supportsImages: true },
    ]);
  });

  it("round-trips a vision model through the edit form", () => {
    const original = item([
      { id: "gpt-4o", name: "GPT-4o", contextWindow: 128000, supportsImages: true },
      { id: "plain" },
    ]);
    const text = formFrom(original).modelsText;
    expect(text).toBe("gpt-4o|GPT-4o|128000|image\nplain");
    expect(parseModels(text)).toEqual(original.models);
  });

  it("drops the marker when no model accepts images", () => {
    expect(formFrom(item([{ id: "plain", name: "Plain" }])).modelsText).toBe("plain|Plain");
  });
});
