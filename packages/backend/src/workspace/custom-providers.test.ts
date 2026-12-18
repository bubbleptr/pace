import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createCustomProvidersService } from "./custom-providers";
import type { CustomProviderUpsertInput } from "@pace/core";

let root: string;
let agentDir: string;
let configPath: string;
let service: ReturnType<typeof createCustomProvidersService>;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "pace-custom-providers-"));
  agentDir = join(root, "agent");
  configPath = join(agentDir, "models.json");
  await mkdir(agentDir, { recursive: true });
  service = createCustomProvidersService({ agentDir });
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

function input(models: CustomProviderUpsertInput["models"]): CustomProviderUpsertInput {
  return {
    id: "my-proxy",
    name: "My Proxy",
    baseUrl: "https://api.example.com/v1",
    apiFormat: "openai-completions",
    apiKey: "sk-test",
    models,
  };
}

async function stored(): Promise<Record<string, unknown>> {
  return JSON.parse(await readFile(configPath, "utf8")) as Record<string, unknown>;
}

function modelEntries(config: Record<string, unknown>): Record<string, unknown>[] {
  const providers = config.providers as Record<string, { models: Record<string, unknown>[] }>;
  return providers["my-proxy"].models;
}

describe("custom providers — image input", () => {
  it("declares input: [text, image] only for opted-in models", async () => {
    const report = await service.upsert(
      input([
        { id: "gpt-4o", name: "GPT-4o", contextWindow: 128000, supportsImages: true },
        { id: "text-only", name: "Text only" },
      ]),
    );
    expect(report.errors).toEqual([]);

    const models = modelEntries(await stored());
    expect(models[0]).toMatchObject({
      id: "gpt-4o",
      input: ["text", "image"],
    });
    // Pi defaults a missing `input` to ["text"], which is what we want here.
    expect(models[1]).not.toHaveProperty("input");
  });

  it("round-trips the capability back into the settings list", async () => {
    await service.upsert(
      input([
        { id: "vision", supportsImages: true },
        { id: "plain" },
      ]),
    );

    const report = await service.list();
    expect(report.providers[0].models).toEqual([
      { id: "vision", supportsImages: true },
      { id: "plain" },
    ]);
  });

  it("reads a hand-written input array", async () => {
    await writeFile(
      configPath,
      JSON.stringify({
        providers: {
          "my-proxy": {
            __paceManaged: true,
            name: "My Proxy",
            baseUrl: "https://api.example.com/v1",
            api: "openai-completions",
            apiKey: "sk-test",
            models: [{ id: "vision", input: ["text", "image"] }],
          },
        },
      }),
      "utf8",
    );

    const report = await service.list();
    expect(report.providers[0].models[0]).toMatchObject({
      id: "vision",
      supportsImages: true,
    });
  });

  it("removes the declaration when the model is edited back to text-only", async () => {
    await service.upsert(input([{ id: "vision", supportsImages: true }]));
    expect(modelEntries(await stored())[0]).toHaveProperty("input");

    await service.upsert(input([{ id: "vision" }]));
    expect(modelEntries(await stored())[0]).not.toHaveProperty("input");
  });

  it("leaves providers Pace does not manage untouched", async () => {
    await writeFile(
      configPath,
      JSON.stringify({
        providers: {
          "hand-written": {
            baseUrl: "https://keep.me",
            api: "openai-completions",
            models: [{ id: "keep-model", input: ["text", "image"] }],
          },
        },
      }),
      "utf8",
    );
    await service.upsert(input([{ id: "vision", supportsImages: true }]));

    const providers = (await stored()).providers as Record<string, unknown>;
    expect(providers["hand-written"]).toEqual({
      baseUrl: "https://keep.me",
      api: "openai-completions",
      models: [{ id: "keep-model", input: ["text", "image"] }],
    });
  });
});
