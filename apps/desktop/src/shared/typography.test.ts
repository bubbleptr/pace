// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest";
import { defaultTypography, readTypography, saveTypography } from "./typography";

afterEach(() => {
  saveTypography(defaultTypography);
  localStorage.clear();
});

it("restores independent preferences and removes CSS overrides on reset", () => {
  const preferences = {
    ...defaultTypography,
    chat: { family: 'Font "Name"', size: 21 },
    terminal: { family: "DejaVu Sans Mono", size: 17 },
    ligatures: true,
  };
  saveTypography(preferences);

  const root = document.documentElement;
  expect(readTypography()).toEqual(preferences);
  expect(root.style.getPropertyValue("--pace-chat-font-choice")).toBe('"Font \\"Name\\"",');
  expect(root.style.getPropertyValue("--pace-chat-size-choice")).toBe("21px");
  expect(root.style.getPropertyValue("--pace-terminal-size-choice")).toBe("17px");
  expect(root.style.getPropertyValue("--pace-code-size-choice")).toBe("");
  expect(root.hasAttribute("data-pace-code-ligatures")).toBe(true);

  saveTypography(defaultTypography);
  expect(readTypography()).toEqual(defaultTypography);
  expect(root.style.getPropertyValue("--pace-chat-font-choice")).toBe("");
  expect(root.hasAttribute("data-pace-code-ligatures")).toBe(false);
});

it("falls back when stored preferences are malformed or out of range", () => {
  localStorage.setItem("pace:typography", '{"chat":{"family":false,"size":100},"ligatures":"true"}');
  expect(readTypography()).toEqual(defaultTypography);
  localStorage.setItem("pace:typography", "{");
  expect(readTypography()).toEqual(defaultTypography);
});
