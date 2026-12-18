# Windows 兼容性检查与适配设计

## 目标与边界

Pace 原本主要面向 macOS 和 Linux。Windows x64 用户应能选择项目、创建和恢复会话、查看文件及变更、运行终端和管理资源。修复不得破坏现有 macOS/Linux 行为，也不得修改用户的项目文件、会话或已安装程序。

这份设计基于 2026-12-18 的代码检查和本机只读验证，不代表所有 Windows 场景已经覆盖。对未复现的问题先补证据，避免把可能风险当作既定缺陷。

## 环境事实

- 当前开发分支为 `fix/windows-compatibility`，安装程序为 `D:\tool\Pace\Pace.exe`（0.3.1）。源码修复不会自动更新已安装程序。
- 工作区声明及 `bun.lock` 中后端 Pi 依赖为 1.10.0；现有 `packages/backend/node_modules` 中解析到 1.3.0。恢复依赖一致前，涉及 Pi 的构建和运行测试不能作为可靠的发布证明。
- 在源码修改前，`app-frame.test.tsx` 有一项样式字符串比较失败，原因是测试期望 LF，而工作区 CSS 使用 CRLF；同次受影响测试其余 69 项通过。
- 不自动打包、不推送。需要安装新版本时再由用户明确授权打包。

## 已确认的问题

| 优先级 | 问题与证据 | 用户影响 |
| --- | --- | --- |
| P0 | `apps/desktop/src/entities/project/project-registry.ts:32-36` 只接受以 `/` 开头的路径；安装版函数已实测拒绝 `D:\\codes\\rust\\pace`。`widgets/app-frame/app-frame.tsx:526-540` 未捕获错误。 | 选择 Windows 文件夹后项目未添加，界面无错误提示。 |
| P0 | `apps/desktop/src/entities/checkout/execution-checkout.ts:42-121` 以 POSIX 分隔符计算路径和层级；Windows 盘符、根路径和 UNC 会产生错误结果。 | 添加项目后，前台或后台 checkout 仍可能失败或选错路径。 |
| P0 | `packages/backend/src/drivers/terminal.ts:198-200` 默认执行 `/bin/zsh -l`。 | 普通 Windows 安装无法打开终端。 |
| P1 | `packages/backend/src/workspace/session-changes.ts:316-329` 将 Windows `relative()` 结果直接传给 Git pathspec，并作为展示路径返回。本机 Git 对 `packages/backend` 有匹配，对 `packages\\backend` 无匹配。 | 嵌套项目的 Changes 可能为空；渲染端路径匹配可能失败。 |
| P1 | `apps/desktop/src/entities/session/session-change-link.ts:8-21` 将 Windows cwd 拼成无效的 `file://` base；`inline-file-refs.ts:18` 拒绝反斜杠。 | 聊天中的文件链接不能可靠打开 Changes 或 Files。 |
| P1 | `packages/backend/src/workspace/resource-diagnostics.ts:41-46` 用 `/` 判断资源目录前缀，而 Windows realpath 通常返回 `\\`。 | 扩展子文件错误可能无法关联至对应资源。 |
| P1 | `apps/desktop/electron/main.ts:739-744` 非 macOS 只允许文件选择；`packages/backend/src/workspace/resource-management.ts:144` 支持导入含 `SKILL.md` 的目录。 | Windows UI 无法通过该入口选择本地 skill 目录。 |
| P2 | `scripts/package-windows.mjs` 支持非 Windows `--force`，但 `scripts/stage-node-pty.mjs:45-46` 依据宿主平台选择 native 包。 | 跨平台或不同架构构建可能缺少目标 Windows x64 原生模块。 |

之前遇到的老会话错误也纳入单独排查：安装版日志显示一次新运行重用了历史 `run-1`，在真实运行期间状态判断回放得到 `completed`，后续普通消息被 SDK 拒绝。该问题不应先归因于 Windows；需要验证运行标识来源、真实会话恢复与状态回放，再确定修复方案。当前源码已有 `initialRunSeq`，不能简单假设恢复时完全没有初始化。

## 设计原则

1. **平台感知路径**：明确盘符路径、UNC 根与 POSIX 路径的根边界和表示；不能把 UNC 的双斜杠折叠成单斜杠，也不能让 `..` 越过盘符或 share 根。对 Windows 本地路径的比较考虑盘符和大小写，而保留显示用路径。Git 和 renderer 协议中的相对路径统一使用 `/`。
2. **错误可见**：选择器取消不报错；选择或注册失败使用项目现有错误反馈方式，避免静默失败。
3. **安全边界不弱化**：文件读取必须维持真实路径在 checkout 内、阻止 `.git` 内容访问。测试 Windows 大小写和符号链接；不能仅修改显示路径而绕过后端校验。
4. **真实运行时验证**：终端按平台选择可用 shell 和对应参数；PTY 冒烟使用 Electron 的 Node 运行时或 Node 测试，不在 Bun 中运行真实 PTY。
5. **兼容既有数据**：不删除或迁移现有用户数据；新增路径规范不得使已有 POSIX 项目、会话 ID 或历史记录不可用。历史冲突修复应保留已保存消息。

## 分批实施

### 第一批：项目、Checkout 与文件路径

- 扩展项目路径归一化，支持盘符、UNC、路径根、`.`/`..`、混合分隔符；拒绝盘符相对路径和不完整 UNC。
- 校正 checkout 的父目录、项目根包含关系、工作树路径和根目录处理。覆盖盘符大小写与不同盘符、UNC share 边界。
- 在 Git 调用边界统一相对 pathspec 和返回路径的分隔符，保留 Git 根与嵌套项目的安全范围。
- 修复聊天文件链接的 Windows 盘符和 UNC 解析、Changes 匹配与 Files fallback；不得将外部 URL 或根外文件当作有效目标。
- 新增 UI 错误反馈和失败测试。覆盖选择目录、成功添加、取消以及选择失败。

### 第二批：终端与资源

- 为 Windows 选择兼容 shell（优先系统提供的 Windows shell）和对应参数，保留 macOS/Linux 的现有行为；处理 shell 不可用时的可见错误。
- 让 Windows 用户可以选择 skill 目录，保留文件导入；避免以覆盖原有文件为代价实现。
- 对扩展诊断使用平台正确的路径边界比较，覆盖相邻名称和软链接。
- 针对 `.git` 大小写和 symlink 真实目标添加 Windows 安全测试；如确认可绕过，在后端统一禁止，并覆盖列表和读取。

### 第三批：构建、依赖及剩余风险

- 核验并恢复冻结依赖；构建入口应检查已解析版本与锁文件一致，不将跳过验证的构建视为发布验证。
- 明确 Windows x64 的原生模块目标；对于非目标宿主的打包，要么正确按目标选择并验证依赖，要么明确拒绝。添加脚本单测，不执行安装包构建。
- 调整 Windows 测试 fixture：原生路径、路径空格/中文、非 zsh 的 shell 和换行符；添加适当的 Windows 自动验证，但不要以跳过替代真实功能覆盖。
- 单独验证 session 恢复/运行 ID 重复的复现和回归；区别历史 ID 冲突、状态回放和队列接收行为。
- 记录并逐项复现以下风险后再处理：Windows 进程树清理；OAuth URL 经 `cmd /c start` 的特殊字符及启动失败；npm/pnpm 的 `.cmd` 启动；Git worktree 带空格、中文和特殊字符的路径；preflight 的 `Path`/`PATH`；文件显示中的分隔符。

## 测试和完成标准

- 每项确定的问题先加入失败的回归测试，再实现最小修复，并确认新测试通过；包括 POSIX 回归和 Windows 路径边界。
- 在真实 Windows 环境验证项目注册、前台和后台 checkout、嵌套 Git Changes、文件链接，以及在 Node/Electron 下的终端创建、输入输出和退出。不能运行的项目必须说明原因，不能声称已通过。
- 按仓库默认验证 `bun run typecheck`、`bun run lint` 和受影响测试；单独报告事先存在的基线问题和依赖不一致，不运行全量发布测试或打包，除非用户明确要求。
- 不以单次安装成功、mock 测试或仅有代码检查代替实机验证；输出未解决风险及需要重新打包才生效的事项。

## 实施中追加的证据与安全边界

- Windows 上 `cmd.exe /c start` 会把没有被安全引用的 OAuth URL 中的 `&` 解释为命令分隔符；使用 `cmd /c echo` 及测试 URL 可复现。源码暂时在启动供应商和 MCP OAuth 前禁用 Windows 浏览器登录，同时禁止默认打开器调用 `cmd`；API Key 不受影响。安全的 Electron 浏览器桥及真实安装版验证尚未完成。当前已安装版本未更新，仍应避免在其中触发 OAuth。
- OAuth 初次红测的 `spawn` mock 未正确拦截调用，测试可能实际调用了 `cmd /c start`，参数包含 `file:///C:/sensitive` 和 `https://example.test/?a=1&b="%25`；不含个人凭据，但由于子进程脱离且输出被忽略，无法确认是否打开文件、浏览器或访问网络。后续测试已修正 mock。
- Windows NTFS 可对目录启用大小写敏感；`path.relative` 在 Windows 仍忽略大小写。已使用隔离临时目录和 junction 复现 `repo` 到同级 `REPO` 的文件访问边界绕过；检查解析后的真实路径时必须考虑实际大小写。检查路径后再打开文件仍有并发替换的竞态，不能把此修复描述为针对恶意并发文件系统改动的完整沙箱。
- `.git` 大小写别名和指向 `.git` 的目录链接均可绕过原有过滤。Windows 和 macOS 上保守阻止不同大小写形式，即便在大小写敏感卷上也可能隐藏名为 `.GIT` 的普通目录；这是避免泄露 Git 元数据的安全取舍。
- 恢复会话以 SDK 上下文中的用户消息数作为运行 ID 种子；上下文压缩后，该数量可能低于 Pace 事件日志的历史运行 ID 高水位。重复 ID 可能使历史事件重放中的最新运行状态判断错误；这是一条可由代码构造的跨平台故障链，但尚不能证明用户当时的具体故障由压缩导致。不得为修复而删除或改写现有 Pi 会话日志。
- 本机测试文件符号链接需要 Windows 开发者模式或权限；目录 junction 无此要求，相关测试应分别保留并如实报告跳过的文件链接测试。
- 此前在已放弃使用的隔离工作区执行 `bun install --frozen-lockfile --ignore-scripts` 失败：Bun 将 `gpt-tokenizer` 和 `@anthropic-ai/sdk` 移入缓存时遇到 `EPERM`。该工作区依赖不完整；主工作区的 Pi 版本不一致也尚未修复，不能把现有环境作为锁定依赖的发布验证。
- 历史 journal 中若已经出现重复的 assistant 消息或 tool ID，subagent 事件缺少运行实例标识，不能可靠推断历史工具的归属。相关三项回归暂时跳过，不能声称所有历史消息碰撞均已解决；不修改既有 journal 或 Pi 会话数据。SDK 对 prompt 的异步拒绝也需要可取消的接收边界，当前不能保证已返回的 synthetic 用户消息代表引擎已接收。
- 原生模块暂存脚本仍可能复用旧的目标目录或从多个版本中选择第一个包，也可能在复制失败后留下不完整目录；尚未验证二进制来源和版本。打包宿主与部分 Pi 版本校验不能证明原生模块或整个构建产物可信。
- 项目注册不能单纯把 Windows 路径全部转成小写：大小写敏感的 NTFS 目录可同时存在不同的 `Repo` 和 `repo`，错误合并会把项目指向错误目录。当前保守拒绝仅大小写不同的新增路径，真实 NTFS 临时目录回归通过；这也会拒绝普通盘或 UNC 上指向同一目录的大小写别名，尚不能同时注册敏感目录中的两个项目。
- Git 超时和输出超限后释放本端管道，避免已退出的父进程因后代继承输出句柄而无限等待；它不会终止独立后代，后代仍可能占用工作目录，操作系统无法终止父进程时也不保证硬性时限。
- 缺少 Pi entry ID 的历史用户事件仅能尽力保留内容；无法确定不同 envelope 是更新还是不同提交，可能出现重复气泡。
- POSIX Git 仓库名以换行结尾的缺陷已通过隔离 WSL Git 夹具复现，但本机 WSL 没有 Node，新增的 POSIX 自动测试尚未在 POSIX Node 环境执行。真实 UNC、Electron 安装版及打包后的 PTY 仍未验证。
- 本地资源导入保留原有确认后覆盖行为；新增源与目标真实路径双向重叠检查。原有覆盖先删除再复制，外部并发或复制失败仍可能造成数据丢失，覆盖前应停止其他写入并自行备份；已有 skill 删除对绑定挂载的递归行为尚未修复。真实 Windows 选择器尚未验证。
