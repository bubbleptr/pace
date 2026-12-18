import { afterEach, describe, expect, it } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { startDomTranslation, useDomTranslation } from "@/shared/dom-translation";
import { languageStorageKey, saveLanguage, zhCN } from "@/shared/i18n";

let session: ReturnType<typeof startDomTranslation> | undefined;

afterEach(() => {
  session?.dispose();
  session = undefined;
  document.body.innerHTML = "";
  window.localStorage.removeItem(languageStorageKey);
});

describe("DOM translation bridge", () => {
  it("leaves the DOM untouched in English", () => {
    document.body.innerHTML =
      '<button aria-label="New Chat">New Chat</button><span>Copy</span>';
    session = startDomTranslation("en");

    expect(document.body.textContent).toBe("New ChatCopy");
    expect(document.querySelector("button")?.getAttribute("aria-label")).toBe(
      "New Chat",
    );
  });

  it("translates rendered labels and accessibility attributes in Chinese", () => {
    document.body.innerHTML =
      '<button aria-label="New Chat" title="Add Project">New Chat</button>' +
      '<span class="label">  Copy  </span>' +
      '<input placeholder="Search models" />';
    session = startDomTranslation("zh-CN");

    expect(document.querySelector("button")?.textContent).toBe("新建对话");
    expect(document.querySelector("button")?.getAttribute("aria-label")).toBe(
      "新建对话",
    );
    expect(document.querySelector("button")?.getAttribute("title")).toBe("添加项目");
    expect(document.querySelector("span")?.textContent).toBe("  复制  ");
    expect(document.querySelector("input")?.getAttribute("placeholder")).toBe(
      "搜索模型",
    );
  });

  it("restores everything when disposed (switching back to English)", () => {
    document.body.innerHTML =
      '<button aria-label="New Chat">New Chat</button><span>Copy</span>';
    session = startDomTranslation("zh-CN");
    expect(document.body.textContent).toBe("新建对话复制");

    session.dispose();
    expect(document.body.textContent).toBe("New ChatCopy");
    expect(document.querySelector("button")?.getAttribute("aria-label")).toBe(
      "New Chat",
    );
    session = undefined;
  });

  it("translates nodes added after the bridge started", async () => {
    document.body.innerHTML = "<div id='host'></div>";
    session = startDomTranslation("zh-CN");
    const host = document.getElementById("host")!;
    host.innerHTML = '<button aria-label="Refresh">Refresh</button>';

    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(host.querySelector("button")?.textContent).toBe("刷新");
    expect(host.querySelector("button")?.getAttribute("aria-label")).toBe("刷新");
  });

  it("keeps untranslated strings and code blocks in English", () => {
    document.body.innerHTML =
      '<span>Some untranslated label</span><pre>New Chat</pre><code>Copy</code>';
    session = startDomTranslation("zh-CN");

    expect(document.querySelector("span")?.textContent).toBe(
      "Some untranslated label",
    );
    expect(document.querySelector("pre")?.textContent).toBe("New Chat");
    expect(document.querySelector("code")?.textContent).toBe("Copy");
    expect(zhCN["Some untranslated label"]).toBeUndefined();
  });

  it("covers the basic action names in the Chinese catalog", () => {
    for (const label of [
      "New Chat",
      "Add Project",
      "Copy",
      "Retry",
      "Refresh",
      "New terminal",
      "Install package",
      "Add server",
      "Withdraw",
      "Steer",
      "Resolve",
      "Back",
      "Forward",
      "Reload",
      "Cancel",
    ]) {
      expect(zhCN[label], `missing translation for ${label}`).toBeTruthy();
    }
  });

  it("translates dynamically composed labels such as `Collapse {section}`", async () => {
    document.body.innerHTML =
      '<button aria-label="Collapse Chats">Collapse Chats</button>' +
      '<button aria-label="New Chat for Pace-Mock">New Chat for Pace-Mock</button>' +
      '<span title="Close Terminal">Close Terminal</span>';
    session = startDomTranslation("zh-CN");
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));

    const buttons = document.querySelectorAll("button");
    expect(buttons[0].getAttribute("aria-label")).toBe("收起对话");
    expect(buttons[1].getAttribute("aria-label")).toBe("Pace-Mock：新建对话");
    expect(document.querySelector("span")?.getAttribute("title")).toBe("关闭终端");
  });

  it("switches a live React tree between English and Chinese", async () => {
    function Toolbar() {
      useDomTranslation();
      return (
        <div>
          <button aria-label="New Chat">New Chat</button>
          <button aria-label="Add Project">Add Project</button>
          <span>Copy</span>
        </div>
      );
    }

    render(<Toolbar />);
    expect(screen.getByRole("button", { name: "New Chat" })).toBeTruthy();

    await act(async () => {
      saveLanguage("zh-CN");
    });
    expect(screen.getByRole("button", { name: "新建对话" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "添加项目" })).toBeTruthy();
    expect(document.body.textContent).toContain("复制");

    await act(async () => {
      saveLanguage("en");
    });
    expect(screen.getByRole("button", { name: "New Chat" })).toBeTruthy();
    expect(document.body.textContent).toContain("Copy");
  });
});
