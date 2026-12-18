export type ChangelogRelease = {
  version: string;
  /** Release calendar date, kept stable across the reader's time zone. */
  date: string;
  title: string;
  summary: string;
  url: string;
  changes: readonly {
    kind: "added" | "improved" | "fixed";
    title: string;
    description: string;
  }[];
};

// Ship release notes with the app so the history is also available offline.
export const changelogReleases: readonly ChangelogRelease[] = [
  {
    version: "0.3.1",
    date: "2026-12-18",
    title: "Windows build, custom providers and a Chinese interface",
    summary: "The first Windows x64 build of Pace, with custom providers in Settings, an English / 简体中文 interface switch, and the bundled Pi engine upgraded to 1.10.0.",
    url: "https://github.com/tiantangliwai/pace/releases/tag/v0.3.1",
    changes: [
      {
        kind: "added",
        title: "Windows x64 installer",
        description: "Pace now ships a Windows x64 NSIS installer that lets you choose the installation directory. The window keeps the system title bar, so minimize, maximize and close are always available.",
      },
      {
        kind: "added",
        title: "Custom providers",
        description: "Settings → Providers has a Custom providers section: add a provider with its API format (OpenAI Completions, OpenAI Responses or Anthropic Messages), base URL, API key and models. Entries are stored in Pi's models.json and can be edited or removed at any time.",
      },
      {
        kind: "added",
        title: "Chinese interface",
        description: "Settings → General switches the interface between English and 简体中文. The choice is remembered on this machine, and anything without a translation stays in English.",
      },
      {
        kind: "improved",
        title: "Bundled Pi 1.10.0",
        description: "The bundled Pi engine is upgraded from 1.3.0 to 1.10.0.",
      },
      {
        kind: "fixed",
        title: "Update checks use this fork",
        description: "In-app update checks now look for releases on tiantangliwai/pace.",
      },
    ],
  },
  {
    version: "0.3.0",
    date: "2026-10-10",
    title: "Comment on pages in the browser",
    summary: "Annotate pages in the embedded browser: click an element or drag over an area, write a comment, and send it to Pi with a cropped screenshot of exactly what you marked.",
    url: "https://github.com/BubblePtr/pace/releases/tag/v0.3.0",
    changes: [
      {
        kind: "added",
        title: "Browser comments",
        description: "Turn on Annotate in the Browser panel (Cmd/Ctrl+Shift+A) and click an element to write a comment. Enter saves it and keeps annotating, Shift+Enter adds a line, and Cmd/Ctrl+Enter saves and sends. Each comment appears in the composer under Browser comments and is sent after your message with a cropped screenshot; removing its chip deletes it.",
      },
      {
        kind: "added",
        title: "Drag to comment on an area",
        description: "In annotation mode, drag over part of a page to comment on that area instead of a single element. The screenshot is cropped around the area, and Pi is told where it sits in the screenshot and in the page.",
      },
      {
        kind: "improved",
        title: "Comments survive reloads",
        description: "Comments belong to the Session, not the page. Reloading or returning to the same URL puts the markers back; if the element is gone, the comment is marked stale and can still be sent with its original screenshot. Comments are discarded when the window closes.",
      },
    ],
  },
  {
    version: "0.2.1",
    date: "2026-10-07",
    title: "Sending a prompt no longer crashes the window",
    summary: "This release fixes a crash in 0.2.0 where sending a prompt could replace the whole window with “Something went wrong”, and keeps the model picker's flyout from staying open.",
    url: "https://github.com/BubblePtr/pace/releases/tag/v0.2.1",
    changes: [
      {
        kind: "fixed",
        title: "No crash while a reply streams",
        description: "Sending a prompt, or typing while a reply was streaming, could replace the window with “Something went wrong” (React error #185) under Pi 1.0's denser event stream. The open Session is now marked read as its results arrive instead of after each render, and chat step labels and text no longer update themselves on every event.",
      },
      {
        kind: "fixed",
        title: "Model picker flyout closes",
        description: "Moving the pointer from a model row to Add Models no longer leaves the previous row highlighted with its options flyout open.",
      },
    ],
  },
  {
    version: "0.2.0",
    date: "2026-10-07",
    title: "Pi 1.0 and reliable sign-in refresh",
    summary: "This release ships Pi 1.0.4 with a leaner codemode and image generation, and fixes signed-in providers failing once their token expired. Pi renamed the Azure provider from azure-openai-responses to azure; if you use Azure, rename it in auth.json, models.json and settings.json, or enter your Azure credentials again in Settings → Providers.",
    url: "https://github.com/BubblePtr/pace/releases/tag/v0.2.0",
    changes: [
      {
        kind: "added",
        title: "Bundled Pi 1.0.4",
        description: "Codemode uses about 40% fewer prompt tokens and its errors tell the model how to recover. Scripts can generate images with models.generateImages(), each image is also saved to a file, and tools.read() returns image files as images.",
      },
      {
        kind: "added",
        title: "Azure Foundry chat models",
        description: "The Azure provider, now named azure, also serves Foundry Chat Completions deployments, starting with azure/deepseek-v4-pro. The AZURE_OPENAI_* environment variables are unchanged.",
      },
      {
        kind: "improved",
        title: "MCP sign-in per server",
        description: "MCP OAuth credentials are stored per server name and URL, so two servers with the same URL can use different accounts. Existing sign-ins move to the first server that uses them, and Settings → MCP shows the new state.",
      },
      {
        kind: "improved",
        title: "One codemode exposure",
        description: "The codemode exposure now finds a server's tools with searchTools(), so the separate codemode-deferred option is gone. Servers already set to codemode-deferred keep working as codemode.",
      },
      {
        kind: "fixed",
        title: "Sign-ins survive token expiry",
        description: "Once an OAuth token expired, providers such as Radius, ChatGPT, GitHub Copilot and Kimi failed with Provider authentication failed because the installed app could not load Pi's refresh code. Tokens now refresh on their own.",
      },
    ],
  },
  {
    version: "0.1.0",
    date: "2026-10-01",
    title: "MCP servers, nested tools and Linux",
    summary: "Manage MCP servers from Settings, see the tool calls that codemode makes on your behalf, and install Pace on Linux. This release ships Pi 0.99.1 and is the first version numbered by semantic versioning: new features now raise the minor version.",
    url: "https://github.com/BubblePtr/pace/releases/tag/v0.1.0",
    changes: [
      {
        kind: "added",
        title: "MCP settings",
        description: "Settings has a new MCP section for the servers in Pi's global mcp.json. See each server's status and tools, enable or disable it, change its exposure, sign in or out with OAuth in your browser, and add or remove stdio and HTTP servers. Changes apply to new sessions; a sign-in reaches running sessions on their next turn.",
      },
      {
        kind: "added",
        title: "Bundled Pi 0.99.1 with codemode, tool search and MCP",
        description: "Sessions load Pi's built-in codemode, tool_search and MCP extensions, so the model can script several tool calls at once, search for tools on demand and call tools from MCP servers.",
      },
      {
        kind: "added",
        title: "Nested tool executions",
        description: "Tool calls that codemode and similar tools start on their own appear under their parent call, with a nested call count, a live label such as Running codemode › server/tool, and failures surfaced on the parent. Trajectory's inspector lists them too, and MCP tools are shown as server/tool.",
      },
      {
        kind: "added",
        title: "Linux x64 builds",
        description: "Every release now ships a Linux x64 AppImage, which updates in place, and a deb package, which is reinstalled for each new version. Linux uses the system window title bar.",
      },
      {
        kind: "added",
        title: "Line counts for each edit",
        description: "Tool step rows show the total +N -M for a batch of edits, and each edit shows its own additions and deletions when expanded.",
      },
      {
        kind: "added",
        title: "Open any file from chat",
        description: "File links in answers open in Files at the linked line even when the file has not changed, and local links render as file chips. Paths written as inline code, such as src/foo.ts:12, become links when the file exists in the checkout.",
      },
      {
        kind: "improved",
        title: "One ChatGPT subscription login",
        description: "Pi 0.99 signs in with ChatGPT through the OpenAI provider and marks ChatGPT / Codex as legacy, so the Subscription tab now offers a single OpenAI entry. If you already signed in with ChatGPT / Codex, its card stays so you can keep using it or sign out.",
      },
      {
        kind: "improved",
        title: "Continuous corners",
        description: "Rounded corners use a squircle shape with an adjusted radius scale, so the interface keeps the same overall softness while circular buttons stay round.",
      },
      {
        kind: "improved",
        title: "Calmer animated icons",
        description: "Animated icons share one 800ms duration, play only when the pointer actually enters them, no longer replay after navigation and no longer shrink when pressed.",
      },
      {
        kind: "fixed",
        title: "Chat file links respond",
        description: "Clicking a chat link to an unchanged file no longer does nothing.",
      },
      {
        kind: "fixed",
        title: "Smaller session records",
        description: "The full bash output that Pi 0.99 attaches for scripts, up to 1 MiB per call, is no longer written to the session journal or sent between processes.",
      },
    ],
  },
  {
    version: "0.0.16",
    date: "2026-09-26",
    title: "Skills and files in your prompt",
    summary: "Insert skills, prompts and workspace files directly into the composer, choose a base branch for a new worktree, and copy diagnostics from About. This release also improves project errors, provider checks and session recovery.",
    url: "https://github.com/BubblePtr/pace/releases/tag/v0.0.16",
    changes: [
      {
        kind: "added",
        title: "Skills and prompts in the composer",
        description: "Type / or use the + menu to choose from Pi's available skills and prompts. Commands appear as inline tokens, and restored drafts recover their leading command token.",
      },
      {
        kind: "added",
        title: "Workspace file references",
        description: "Type @ or choose Reference file from the + menu to search files and directories in the current project or session checkout. Tokens show a short name while preserving the full relative path when sent.",
      },
      {
        kind: "added",
        title: "Choose a worktree's base branch",
        description: "Before starting a session in a new worktree, choose its base branch from the draft's Location row. Your selection is preserved while Git information loads.",
      },
      {
        kind: "added",
        title: "Copy diagnostics from About",
        description: "About & Updates has a Copy diagnostics button for sharing app, runtime and system details in a bug report.",
      },
      {
        kind: "improved",
        title: "Readable prompt tokens and menus",
        description: "Skills, prompts and file references remain readable as tokens in sent messages. Tokens align with surrounding text, menu icons use a consistent size, and long suggestions stay within the input width.",
      },
      {
        kind: "improved",
        title: "Clearer project and branch status",
        description: "Projects with missing directories are dimmed in the sidebar, and starting a session explains which folder is missing. Drafts show No branch when there is no current branch.",
      },
      {
        kind: "fixed",
        title: "Session names follow your input",
        description: "Automatic session naming uses the prompt you typed instead of the expanded skill or prompt content.",
      },
      {
        kind: "fixed",
        title: "More reliable provider checks",
        description: "Connection checks try the provider's default model first. Expired OAuth credentials offer Sign in again, while network failures during credential refresh are reported as connection problems.",
      },
      {
        kind: "fixed",
        title: "Model lists stay in sync",
        description: "Model catalog changes refresh the settings page and open selectors together. Refreshing model lists no longer cancels another refresh already in progress.",
      },
      {
        kind: "fixed",
        title: "Session recovery and history retries",
        description: "Reconnecting preserves sessions that are already live, viewing archived sessions keeps them unsubscribed, and retrying a failed history load no longer repeats the failed read unnecessarily.",
      },
    ],
  },
  {
    version: "0.0.15",
    date: "2026-09-23",
    title: "Models you can actually use",
    summary: "Pace now ships Pi 0.87.1, lists only the models your account or API key can use, checks provider connections from Settings, and keeps the model selector in step with the Models page.",
    url: "https://github.com/BubblePtr/pace/releases/tag/v0.0.15",
    changes: [
      {
        kind: "added",
        title: "Check provider connections",
        description: "Settings → Providers has a Check button on each configured card. It sends a one-token request and shows a single status: Working, Sign-in expired, API key rejected, Not covered by your plan, Can't reach provider or Check failed. An expired subscription sign-in offers Sign in again, and the raw provider error sits behind Details.",
      },
      {
        kind: "added",
        title: "Refresh models from Settings",
        description: "Settings → Models refreshes the model catalog from pi.dev once per visit, and Refresh models forces it. New upstream models appear without waiting for a Pace update, open sessions pick them up without a restart, and the page shows the last refresh time and any per-provider errors.",
      },
      {
        kind: "added",
        title: "Select all per provider",
        description: "Each provider card on the Models page has a Select all checkbox that selects or clears every model of that provider, and shows a partial state when only some are selected.",
      },
      {
        kind: "improved",
        title: "Only models your account can use",
        description: "The ChatGPT subscription lists the models your plan offers, including ones Pi's catalog does not know yet, and drops retired ones such as gpt-5.3-codex-spark. OpenAI and Anthropic API keys list only the catalog models the key can access. If the account list cannot be fetched, Pace falls back to Pi's catalog.",
      },
      {
        kind: "improved",
        title: "Channel names in the model selector",
        description: "When two providers serve the same model, such as the ChatGPT subscription and an OpenAI API key, each row names its channel so they no longer read as duplicates.",
      },
      {
        kind: "improved",
        title: "New sign-ins reach open sessions",
        description: "Logging in to a provider or adding an API key in Settings updates the model list of sessions that are already open, instead of only new sessions.",
      },
      {
        kind: "improved",
        title: "Clearer plan errors",
        description: "When a run fails because the model is not included in your subscription plan, the chat says so and points to Settings → Providers instead of showing a generic Run failed.",
      },
      {
        kind: "improved",
        title: "Bundled Pi 0.87.1",
        description: "Adds Claude Opus 5.5 and GPT-6 Sol and Luna, makes Grok 4.7 the xAI default, adds per-model image input limits, and fixes compaction summaries that Claude Fable 5.1 refused.",
      },
      {
        kind: "fixed",
        title: "Model selector matches Settings",
        description: "The selector in a live session listed models in a different order than Settings, and kept showing models you had just hidden until you navigated away. Both now use one order and update as soon as you save. Clearing every model now hides them all instead of silently showing every model again.",
      },
    ],
  },
  {
    version: "0.0.14",
    date: "2026-09-20",
    title: "Pi 0.86 and one composer",
    summary: "Pace now ships Pi 0.86.0, shows what changed in a session's prompt and tools, and the Draft to Live handoff reads as a single composer with a shared Location row.",
    url: "https://github.com/BubblePtr/pace/releases/tag/v0.0.14",
    changes: [
      {
        kind: "added",
        title: "Context-change notices",
        description: "When Pi adds or removes tools or updates a prompt section mid-session, the conversation shows a compact notice such as \"Tools changed: +write, \u2212bash\" instead of hiding it. The Trajectory view no longer shows these entries as assistant turns.",
      },
      {
        kind: "added",
        title: "Pi SDK version on the About page",
        description: "Settings \u2192 About & Updates lists the bundled Pi SDK version next to the Pace version, so bug reports can name both.",
      },
      {
        kind: "added",
        title: "Pi colors on the home screen",
        description: "The empty-state title carries a Pi three-color sweep, the draft composer gets a matching accent ring while focused or sending, and the model selector shows provider marks. Everything else stays black and white; reduced-motion users get a static gradient.",
      },
      {
        kind: "improved",
        title: "Draft to Live is one composer",
        description: "Submitting a draft no longer swaps the composer: width stays at 44rem, the footer is a Location row (project folder or worktree, branch, usage ring) that exists in both states, the branch chip carries the draft value through session creation, and the Project selector moved under the hero title where it fades out with it.",
      },
      {
        kind: "improved",
        title: "Bundled Pi 0.86.0",
        description: "Brings Pi's prompt-cache warming, per-model compaction budgets, an offline Radius model catalog and a long list of provider fixes (Copilot GPT models, DeepSeek, Gemini thinking levels, Bedrock cache pricing, OpenRouter session headers).",
      },
      {
        kind: "fixed",
        title: "Package actions from the installed app",
        description: "Installing, updating or removing npm or git Pi packages failed with spawn npm ENOENT when Pace was launched from Finder. Pace now finds npm, pnpm or bun in the usual install locations and prepends its directory to PATH for that operation; an explicit npmCommand in Pi settings still wins.",
      },
    ],
  },
  {
    version: "0.0.13",
    date: "2026-09-19",
    title: "Every Pi provider",
    summary: "Settings now lists every provider the bundled Pi runtime supports — Radius included — with brand marks and a filter for the long API-key list.",
    url: "https://github.com/BubblePtr/pace/releases/tag/v0.0.13",
    changes: [
      {
        kind: "added",
        title: "All Pi providers in Settings",
        description: "Providers comes straight from the bundled Pi runtime instead of a fixed short list, so all 40 providers Pi 0.85.1 knows — Radius, GitHub Copilot, Kimi For Coding, OpenRouter, Google, Groq, Mistral and the rest — can be signed into by subscription or API key. Future Pi upgrades bring new providers along automatically.",
      },
      {
        kind: "added",
        title: "Radius sign-in",
        description: "Log in to Earendil's Radius gateway with a subscription (browser flow) or an API key, and see its official mark on the card.",
      },
      {
        kind: "improved",
        title: "Provider cards you can scan",
        description: "Configured providers sort to the top, every provider carries a brand mark or a letter badge, and the API Key tab has a filter box so the long list stays quick to search.",
      },
    ],
  },
  {
    version: "0.0.12",
    date: "2026-09-18",
    title: "Command the queue",
    summary: "Drag queued follow-ups into order or promote one to steer the run, sessions name themselves, and the Browser starts clean.",
    url: "https://github.com/BubblePtr/pace/releases/tag/v0.0.12",
    changes: [
      {
        kind: "added",
        title: "Reorder and steer from the queue",
        description: "Drag queued follow-ups into the order you want, or send one straight into the running turn as a steer. Reordering stays off when Pi's follow-up mode is \"all\", where the whole batch goes to the agent anyway.",
      },
      {
        kind: "added",
        title: "Sessions name themselves",
        description: "An untitled session gets a name from its first reply, generated on the session's own model — no extension to install.",
      },
      {
        kind: "improved",
        title: "Browser starts blank",
        description: "Opening the Browser surface always starts from a clean empty state instead of restoring last session's tabs, and load failures explain themselves in plain English next to the raw error code.",
      },
      {
        kind: "improved",
        title: "Tighter shell boundaries",
        description: "The renderer ships a baseline content security policy, and only Pace's own window can invoke app commands — embedded browser tabs are turned away.",
      },
      {
        kind: "fixed",
        title: "Interrupted runs stay finished",
        description: "A run cut off when Pi was killed no longer comes back to life with a running clock the next time the session opens; it settles as interrupted.",
      },
      {
        kind: "fixed",
        title: "Queued consumption tracked by id",
        description: "Queued follow-ups are reconciled with Pi's queue by message id instead of text matching, so a message the agent picks up is marked processing reliably — even after a cold reload or a retry.",
      },
      {
        kind: "fixed",
        title: "Packages page polish",
        description: "The Remove action reads as a secondary button, empty states speak consistently, and the install dialog warns that git installs can take a minute or two.",
      },
    ],
  },
  {
    version: "0.0.11",
    date: "2026-09-17",
    title: "A cost cockpit",
    summary: "Usage rebuilds around spend with period deltas and a rhythm heatmap, and the composer's model choice applies from the very first message.",
    url: "https://github.com/BubblePtr/pace/releases/tag/v0.0.11",
    changes: [
      {
        kind: "improved",
        title: "Usage is a cost cockpit",
        description: "Pick a period — 7, 30 or 90 days, or all time — and read four KPI tiles with sparklines and period-over-period deltas, a daily cost line, a weekday × hour rhythm heatmap in your local time, and ranked rows by project, model, tool and skill.",
      },
      {
        kind: "improved",
        title: "Bundled Pi 0.85.1",
        description: "Sessions run on the newer Pi runtime without any extra setup.",
      },
      {
        kind: "fixed",
        title: "Composer model applies from the start",
        description: "The model and thinking level picked in the composer now reach Pi when the session is created, so even the first message runs on your choice.",
      },
      {
        kind: "fixed",
        title: "Child sessions resolve after restart",
        description: "A finished subagent's session file is resolved through the session manager, so opening a child's timeline keeps working once the live runtime is gone.",
      },
      {
        kind: "fixed",
        title: "Open child session reads as a button",
        description: "The Inspector action renders as a filled button again instead of a text link that was easy to miss.",
      },
    ],
  },
  {
    version: "0.0.10",
    date: "2026-09-15",
    title: "Follow your subagents",
    summary: "Agent steps open their child sessions, running subagents can be stopped from the Inspector, and dock hints stop covering their neighbors.",
    url: "https://github.com/BubblePtr/pace/releases/tag/v0.0.10",
    changes: [
      {
        kind: "added",
        title: "Open child sessions",
        description: "Agent steps in the Trajectory resolve to the subagent's real session. Select one in the Inspector to jump into the child's own timeline.",
      },
      {
        kind: "added",
        title: "Subagent controls",
        description: "The Inspector can stop a running subagent, or send it a follow-up when the extension advertises support.",
      },
      {
        kind: "fixed",
        title: "Hints keep their distance",
        description: "Package cards no longer flash tooltips for truncated text, and dock rail hints open to the left instead of covering neighboring icons.",
      },
    ],
  },
  {
    version: "0.0.9",
    date: "2026-09-14",
    title: "Instant history, isolated sessions",
    summary: "Past sessions open without waiting for Pi, every running session gets its own process, and extensions no longer need a system Node.js.",
    url: "https://github.com/BubblePtr/pace/releases/tag/v0.0.9",
    changes: [
      {
        kind: "improved",
        title: "Session history opens instantly",
        description: "Reopening a past session shows its timeline right away from the local journal. Pi and its extensions start only when you send a message, queue one, or switch models.",
      },
      {
        kind: "improved",
        title: "Isolated session processes",
        description: "Each running session gets its own Pi process and working directory, so projects no longer leak plugin state into each other and a crashed session leaves the others running.",
      },
      {
        kind: "improved",
        title: "Extensions without extra setup",
        description: "Background extensions such as pi-subagents run inside the session's own runtime; installing Node.js 22.19+ separately is no longer required.",
      },
    ],
  },
  {
    version: "0.0.8",
    date: "2026-09-13",
    title: "Quieter fixes",
    summary: "Utility icons stay still, failed tools keep to one line, and ordinary inputs get their own borders back.",
    url: "https://github.com/BubblePtr/pace/releases/tag/v0.0.8",
    changes: [
      {
        kind: "fixed",
        title: "Static utility icons",
        description: "The Add Project button and the project and session overflow menus show still icons again instead of animating on hover.",
      },
      {
        kind: "fixed",
        title: "One-line failed tools",
        description: "A failed tool call no longer wraps its status and duration onto a second line in the trajectory.",
      },
      {
        kind: "fixed",
        title: "Input elevation restored",
        description: "Ordinary text inputs return to their default border and focus styles, while the chat composer keeps a subtle outer shadow of its own.",
      },
    ],
  },
  {
    version: "0.0.7",
    date: "2026-09-12",
    title: "A steadier workspace",
    summary: "Shell icons animate on hover, pane headers line up, and background sessions no longer steal the Live Chat.",
    url: "https://github.com/BubblePtr/pace/releases/tag/v0.0.7",
    changes: [
      {
        kind: "improved",
        title: "Animated shell icons",
        description: "Sidebar, header and Settings navigation icons play a short animation on hover, staying still for touch, disabled and reduced-motion states.",
      },
      {
        kind: "improved",
        title: "Aligned pane headers",
        description: "The Trajectory title and refresh action move into the left pane header, both panes share one header line and divider, and the session list is simpler.",
      },
      {
        kind: "improved",
        title: "Quieter sidebar actions",
        description: "Row action buttons signal hover with icon color alone, keeping the row background steady.",
      },
      {
        kind: "fixed",
        title: "Live Chat stays put",
        description: "Viewing a finished session is no longer interrupted by events from a running one, and late replies no longer write into a session you switched away from.",
      },
      {
        kind: "fixed",
        title: "Background extensions run on system Node",
        description: "Extensions with background runners such as pi-subagents now launch through the machine's own Node.js 22.19+. Preflight shows the detected Node or how to fix it, and regular sessions keep working without it.",
      },
    ],
  },
  {
    version: "0.0.6",
    date: "2026-09-11",
    title: "A tidier session list",
    summary: "Sessions order by your last message, the list header is simpler, and stale state no longer revives finished tools.",
    url: "https://github.com/BubblePtr/pace/releases/tag/v0.0.6",
    changes: [
      {
        kind: "improved",
        title: "Sessions ordered by your last message",
        description: "The sidebar sorts sessions by when you last sent a message instead of grouping by run state.",
      },
      {
        kind: "improved",
        title: "Simpler session list header",
        description: "The session list drops its edge fades and extra header chrome.",
      },
      {
        kind: "fixed",
        title: "Finished tools stay finished",
        description: "A stale projection could rewind the conversation and show completed tools as running again, erasing their results. Out-of-order state is now ignored.",
      },
      {
        kind: "fixed",
        title: "Session titles stay clear of the dock",
        description: "Long session titles are constrained so they no longer cover the dock.",
      },
      {
        kind: "fixed",
        title: "Drafts keep a clean slate",
        description: "Background updates from a session still being created no longer leak into a new draft.",
      },
    ],
  },
  {
    version: "0.0.5",
    date: "2026-09-11",
    title: "Follow changes from chat",
    summary: "Open changed files from chat, keep workspace changes fresh, and see when a session is resuming.",
    url: "https://github.com/BubblePtr/pace/releases/tag/v0.0.5",
    changes: [
      {
        kind: "added",
        title: "Chat links open Changes",
        description: "Click a changed file link in chat to open the Changes dock and jump to that file's diff.",
      },
      {
        kind: "improved",
        title: "Workspace changes stay current",
        description: "Changes refreshes after agent activity and Git metadata changes, including commits, staging and branch switches outside Pace.",
      },
      {
        kind: "improved",
        title: "Session resume status",
        description: "A status line shows when a session is resuming while its runtime snapshot loads.",
      },
      {
        kind: "improved",
        title: "Simpler Changes and Files panels",
        description: "Flatter layouts give file content more room, with consistent empty states across the dock.",
      },
      {
        kind: "fixed",
        title: "Correct branch after creating a worktree",
        description: "The branch selector waits for the session runtime to bind before reading its branch.",
      },
      {
        kind: "fixed",
        title: "Trajectory headers stay aligned",
        description: "Sticky run headers keep their position while you scroll through the trajectory.",
      },
      {
        kind: "fixed",
        title: "Visible update indicators in Settings",
        description: "Settings navigation now shows when an app update is available.",
      },
      {
        kind: "fixed",
        title: "Browser views after window reload",
        description: "Reloading the app window hides native browser views until the dock reopens, while keeping their tabs and pages alive.",
      },
      {
        kind: "fixed",
        title: "Smaller session journals",
        description: "Cumulative tool-output updates are no longer written repeatedly to the session journal. Live output and completed tool results remain available.",
      },
    ],
  },
  {
    version: "0.0.4",
    date: "2026-09-10",
    title: "Discover and manage Pi packages",
    summary: "Find Pi packages in the new marketplace, manage their resources, and work more comfortably in the Changes and Files panels.",
    url: "https://github.com/BubblePtr/pace/releases/tag/v0.0.4",
    changes: [
      {
        kind: "added",
        title: "Packages marketplace",
        description: "Open Packages from the sidebar to browse the npm Pi package catalog. Explore themed collections, search across pages, and switch between Discover, Installed and Updates.",
      },
      {
        kind: "added",
        title: "Package and resource management",
        description: "Install, update and remove packages, enable or disable their resources, and import local extensions, skills, prompts and themes.",
      },
      {
        kind: "added",
        title: "Resource details and diagnostics",
        description: "Inspect where resources come from, check available package updates, and review extension errors from the most recently active session.",
      },
      {
        kind: "improved",
        title: "Clearer Files layout",
        description: "The directory tree sits to the right of the file preview in wider windows, with simpler styling and a clearer Files dock icon.",
      },
      {
        kind: "improved",
        title: "Easier marketplace browsing",
        description: "Package card titles stay on one line with clearer hover feedback, and the search input uses a more readable text size.",
      },
      {
        kind: "fixed",
        title: "Changes panel in narrow windows",
        description: "Changes keeps a compact layout in narrow windows, header controls remain usable while scrolling, and clearing all changes shows the empty state correctly.",
      },
    ],
  },
  {
    version: "0.0.3",
    date: "2026-09-09",
    title: "PiGUI becomes Pace",
    summary: "The app is now called Pace, with a new icon, a Files surface, stacked diffs, and automatic migration of your existing data.",
    url: "https://github.com/BubblePtr/pace/releases/tag/v0.0.3",
    changes: [
      {
        kind: "added",
        title: "Pace identity",
        description: "New name, app icon and wordmark. The GitHub repository moved to BubblePtr/pace; old links redirect.",
      },
      {
        kind: "added",
        title: "Files surface",
        description: "Browse the Session checkout as a read-only tree with file preview from the dock, next to Changes, Terminal and Browser.",
      },
      {
        kind: "added",
        title: "Stacked diffs in Changes",
        description: "Every changed file is stacked in one scrollable view with an outline, collapse and expand controls, and unified diffs.",
      },
      {
        kind: "improved",
        title: "Data migration",
        description: "On first launch Pace moves ~/.pigui to ~/.pace and the Electron profile to Application Support/Pace, keeping sessions, project registry and drafts. PIGUI_DATA_DIR still works as a deprecated alias of PACE_DATA_DIR.",
      },
      {
        kind: "improved",
        title: "Quieter sidebar",
        description: "Section and row actions appear on hover, and the session header follows the session name with a normal weight.",
      },
      {
        kind: "fixed",
        title: "Draft to Live handoff",
        description: "A new session opens as Live as soon as it is created instead of waiting for Pi to accept the first prompt.",
      },
      {
        kind: "fixed",
        title: "Input method Enter",
        description: "Confirming a candidate in a CJK input method no longer sends the message.",
      },
      {
        kind: "fixed",
        title: "Dense trajectory strip",
        description: "Very long trajectories no longer overflow the strip horizontally.",
      },
    ],
  },
  {
    version: "0.0.2",
    date: "2026-09-08",
    title: "Chat freely, stay up to date",
    summary: "Start a conversation without a project, update PiGUI in the app, and find sessions more easily.",
    url: "https://github.com/BubblePtr/pace/releases/tag/v0.0.2",
    changes: [
      {
        kind: "added",
        title: "Projectless Chat",
        description: "Start a chat without choosing a repository. Manage chats in their own sidebar group and configure their workspace in Settings.",
      },
      {
        kind: "added",
        title: "In-app updates",
        description: "Check, download, and install future releases from About & Updates, with update indicators in the sidebar and an entry in the macOS app menu. Upgrade from v0.0.1 manually once to enable this.",
      },
      {
        kind: "added",
        title: "Release history",
        description: "Read release notes in Settings, even offline, and open the full release on GitHub.",
      },
      {
        kind: "improved",
        title: "Settings in place",
        description: "Open Settings in a dialog while keeping your current session and unsent draft in place.",
      },
      {
        kind: "improved",
        title: "Find your trajectory",
        description: "Filter sessions by presence, switch between recent and project ordering, identify archived sessions, and open a trajectory from the sidebar.",
      },
      {
        kind: "fixed",
        title: "More predictable chat interactions",
        description: "Session titles follow Pi name changes, the branch selector appears after creating a project session, and single tool calls expand with one click. New Chat navigation, workspace recovery, and chat styling are more consistent.",
      },
      {
        kind: "fixed",
        title: "Explicit browser and terminal creation",
        description: "Opening an empty dock surface no longer creates a browser tab or terminal automatically; create one when you need it.",
      },
    ],
  },
  {
    version: "0.0.1",
    date: "2026-09-06",
    title: "A workspace for Pi",
    summary: "The first PiGUI release brings Pi Agent to your macOS desktop.",
    url: "https://github.com/BubblePtr/pace/releases/tag/v0.0.1",
    changes: [
      {
        kind: "added",
        title: "Projects and sessions",
        description: "Create, resume, and manage Pi sessions by project.",
      },
      {
        kind: "added",
        title: "Chat and trajectory",
        description: "Follow conversations, inspect tool calls, and see token usage and costs.",
      },
      {
        kind: "added",
        title: "Browser and terminal",
        description: "Preview pages in browser tabs, send page annotations to your session, and work in the built-in terminal.",
      },
      {
        kind: "added",
        title: "Providers and models",
        description: "Connect your providers, choose a model, and adjust its thinking level.",
      },
    ],
  },
];
