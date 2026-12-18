/**
 * Simplified Chinese catalog.
 *
 * Keys are the English source strings used at the call sites (`t("Settings")`),
 * so a missing entry degrades to English instead of leaking a key. Values may
 * contain `{name}` placeholders that `translate()` fills from the params.
 */
export const settingsZhCN: Record<string, string> = {
  // Settings shell
  Settings: "设置",
  "Settings sections": "设置分区",
  General: "通用",
  Providers: "服务商",
  Models: "模型",
  MCP: "MCP",
  Chats: "对话",
  Changelog: "更新日志",
  "About & Updates": "关于与更新",
  About: "关于",

  // Appearance / theme section
  Appearance: "外观",
  "Choose the colors Pace uses for its interface.": "选择 Pace 界面使用的配色。",
  Theme: "主题",
  "Color mode": "明暗模式",
  "Follow system": "跟随系统",
  "Follow the operating system.": "跟随操作系统的外观设置。",
  "Light mode": "浅色",
  "Always use light surfaces.": "始终使用浅色界面。",
  "Dark mode": "深色",
  "Always use dark surfaces.": "始终使用深色界面。",
  "This theme always uses dark colors.": "该主题固定使用深色配色。",
  "The theme applies immediately and is remembered on this device.":
    "主题切换立即生效，并会记住在本机的选择。",
  "Pace's original restrained grayscale look.": "Pace 原有的克制灰阶配色。",
  "Atom's classic blue-gray palette with soft syntax colors.":
    "Atom 经典蓝灰底色与柔和的语法高亮。",
  "A cooler, higher-contrast take on One Dark from VS Code.":
    "VS Code 版 One Dark，色调更冷、对比更强。",
  "Vivid purple, pink and cyan on a deep violet-gray base.":
    "深紫灰底上的明亮紫、粉、青配色。",
  "Muted arctic blues with a calm, low-contrast accent.":
    "柔和的极地蓝与低对比强调色。",
  "GitHub's near-black surfaces and bright blue links.":
    "GitHub 近黑底色与明亮蓝色链接。",

  // Language section
  Language: "界面语言",
  "Choose the language Pace uses for its interface.": "选择 Pace 界面使用的语言。",
  "Interface in English.": "界面使用英文。",
  "The language applies immediately. Untranslated screens stay in English.":
    "语言切换立即生效，尚未翻译的界面仍显示英文。",

  // Provider cards
  "Not configured": "未配置",
  "Subscription · {label}": "订阅 · {label}",
  "Subscription connected": "订阅已连接",
  "API key · {hint}": "API 密钥 · {hint}",
  "API key configured": "已配置 API 密钥",
  Configured: "已配置",
  "Sign-in expired": "登录已过期",
  "API key rejected": "API 密钥被拒绝",
  "Not covered by your plan": "当前套餐不包含",
  "Can't reach provider": "无法连接服务商",
  "Check failed": "检查失败",
  Working: "可用",
  "Connection test failed": "连接测试失败",
  Details: "详情",
  "Checking…": "检查中…",
  Check: "检查",
  "{label} actions": "{label} 操作",
  "Remove key…": "移除密钥…",
  "Remove credentials for {label}? This cannot be undone from the UI.":
    "确定移除 {label} 的凭据吗？该操作无法在界面中撤销。",
  "{label} API key": "{label} API 密钥",
  "Paste API key": "粘贴 API 密钥",
  "Replace key": "替换密钥",
  "Save key": "保存密钥",
  "Waiting for browser…": "等待浏览器授权…",
  "Sign in again": "重新登录",
  "Login with subscription": "使用订阅登录",
  "Log out…": "退出登录…",
  "Log out of {label} subscription?": "确定退出 {label} 的订阅登录吗？",

  // Providers section
  "Configure model credentials. Keys are stored in Pi": "配置模型凭据。密钥保存在 Pi 的",
  "and never shown in full after save.": "中，保存后不再完整显示。",
  "{count} providers configured": "已配置 {count} 个服务商",
  Subscription: "订阅",
  "API Key": "API 密钥",
  "Log in with a provider subscription via Pi OAuth (browser). Uses the same Pi":
    "通过 Pi OAuth（浏览器）使用服务商订阅登录，与本地 TUI 共用同一个 Pi",
  "as the local TUI.": "。",
  "Paste an API key for a provider that accepts one.": "为支持 API 密钥的服务商粘贴密钥。",
  "Filter providers": "筛选服务商",
  "Could not load provider status.": "无法加载服务商状态。",
  "Loading…": "加载中…",

  // Custom providers
  "Custom providers": "自定义服务商",
  "Connect any OpenAI-compatible or Anthropic-style API. Saved to":
    "接入任意兼容 OpenAI 或 Anthropic 风格的 API，配置保存在",
  "Add provider": "添加服务商",
  "Edit custom provider": "编辑自定义服务商",
  "New custom provider": "新建自定义服务商",
  "Provider ID": "服务商 ID",
  "Display name": "显示名称",
  "Base URL": "接口地址（Base URL）",
  "API format": "接口格式",
  "API key (leave blank to keep current)": "API 密钥（留空则保持当前密钥）",
  "API key": "API 密钥",
  "One model per line:": "每行一个模型：",
  "Image input (input)": "图片输入（input）",
  "Select every model that can read attached images. Selected models get input: [text, image] in models.json.":
    "勾选所有支持读取图片的模型，勾选后会在 models.json 中写入 input: [text, image]。",
  "{count} model(s) accept images": "{count} 个模型支持图片输入",
  "Save changes": "保存修改",
  Cancel: "取消",
  "Key: {hint} · {count} model(s)": "密钥：{hint} · {count} 个模型",
  "not set": "未设置",
  "Edit…": "编辑…",
  "Remove…": "移除…",
  'Remove custom provider "{name}"?': "确定移除自定义服务商“{name}”吗？",
  "Could not load custom providers.": "无法加载自定义服务商。",

  // Models section
  "Choose which models the composer model selector offers.":
    "选择输入框模型选择器中显示的模型。",
  "Refresh models": "刷新模型",
  "Last refreshed ·": "最近刷新 ·",
  "Refresh is unavailable while PI_OFFLINE is set.": "PI_OFFLINE 已设置，无法刷新。",
  "No models are available yet. Configure a provider in Providers first.":
    "暂无可用模型，请先在“服务商”中完成配置。",
  "Select all": "全选",
  "{label} models": "{label} 模型",
  "Could not refresh models.": "无法刷新模型。",
  "Could not load the model catalog.": "无法加载模型目录。",

  // Chats section
  "Each Chat Session works in its own folder under this directory.":
    "每个对话会话都在该目录下的独立文件夹中运行。",
  "Chat workspace path unavailable.": "无法获取对话工作区路径。",
  "Open folder": "打开文件夹",

  // About & updates
  "Pace Agent": "Pace Agent",
  "Version {version}": "版本 {version}",
  "Loading version…": "正在加载版本…",
  "Check for updates": "检查更新",
  "Restart to update": "重启并更新",
  Copied: "已复制",
  "Copy diagnostics": "复制诊断信息",
  "Updates are unavailable in this build.": "当前构建不支持自动更新。",
  "You're up to date.": "已是最新版本。",
  "Checking for updates…": "正在检查更新…",
  "Version {version} is available.": "有新版本 {version} 可用。",
  "An update is available.": "有可用更新。",
  "Downloading update… {percent}%": "正在下载更新… {percent}%",
  "Downloading update…": "正在下载更新…",
  "Version {version} is ready to install.": "版本 {version} 已准备好安装。",
  "An update is ready to install.": "更新已准备好安装。",
  "Could not check for updates.": "无法检查更新。",
  Ready: "就绪",
  "Update ready to install": "更新已可安装",
  Update: "更新",
  "Update available": "有可用更新",

  // App shell
  "Checking environment readiness…": "正在检查运行环境…",
  "Could not load environment preflight status:": "无法加载环境预检状态：",
  "Opening environment check…": "正在打开环境检查…",
};
