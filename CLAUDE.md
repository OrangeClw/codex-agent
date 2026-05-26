# CLAUDE.md

本文件给在本仓库工作的 AI 助手读。它说明这个仓库**是什么**、**不是什么**、以及在这里应该怎么改东西。

> ⚠️ 仓库目录名是 `codex-agent`（历史遗留），但项目本身已经是 **`claude-agent`** —— v2.0.0 起已从 OpenAI Codex CLI 完整迁移到 Anthropic Claude Code CLI。新代码统一用 `claude-agent` 命名。

## 这是什么

一个 [OpenClaw](https://github.com/openclaw/openclaw) **skill**，让 OpenClaw 代替用户操作本机的 Claude Code CLI：
- **tmux** 像人一样操作 Claude Code（读屏、发指令、按回车）
- **hook** 在 Claude Code 完成 turn 或弹权限提示时唤醒 OpenClaw，同时给用户发 Telegram 通知

完整背景见 [README.md](README.md)、安装见 [INSTALL.md](INSTALL.md)、版本变更见 [CHANGELOG.md](CHANGELOG.md)。

## 这不是什么

- **不是一个可编译的项目**：没有 `package.json` / `pom.xml` / `requirements.txt`，没有构建步骤，也没有单元测试
- **不是 Claude Code 的一部分**：它**操作** Claude Code，不**包含** Claude Code
- **不是普通仓库**：装到 `$OPENCLAW_WORKSPACE/skills/claude-agent/` 后由 OpenClaw 在运行时加载，所有路径用相对路径或 `<skill_dir>` 占位
- **不要写 CLAUDE.md 以外的新文档文件**，除非用户明确要求；新规则优先合并进 SKILL.md / 已有 knowledge 文件

## 文件结构（运行时入口）

```
codex-agent/                  ← repo root（目录名遗留）
├── SKILL.md                  ← ★ OpenClaw 读这个，是 skill 的"程序入口"
├── README.md / README_EN.md  ← 给人读的项目介绍
├── INSTALL.md                ← 7 步安装指南（也可投喂给 OpenClaw 自动配置）
├── CHANGELOG.md              ← 版本变更
│
├── hooks/                    ← 运行时实际执行的脚本（用户机器上跑）
│   ├── on_complete.py        ← Claude Code Stop hook，stdin JSON
│   ├── pane_monitor.sh       ← tmux pane 轮询，检测权限提示
│   ├── start_claude.sh       ← 创建 tmux session + 启 Claude Code + 起 monitor
│   └── stop_claude.sh        ← 反向清理
│
├── knowledge/                ← 给 OpenClaw 读的 Claude Code 知识库（按需加载）
│   ├── features.md           ← CLI 参数 / 斜杠命令 / 内置工具
│   ├── config_schema.md      ← ~/.claude/settings.json 字段定义
│   ├── capabilities.md       ← 本机实际能力（MCP/模型）
│   ├── prompting_patterns.md ← 提示词模式库
│   ├── UPDATE_PROTOCOL.md    ← 知识库更新协议
│   └── changelog.md          ← Claude Code 版本变更追踪
│
├── workflows/                ← 详细工作流文档
│   ├── standard_task.md      ← 标准任务 9 步流程
│   └── knowledge_update.md   ← 知识库更新流程
│
├── references/
│   └── claude-code-reference.md
│
└── state/                    ← 运行时维护的小状态
    ├── version.txt           ← 上次知识库更新时的 claude --version
    └── last_updated.txt      ← 上次更新日期（用于"超 7 天"触发）
```

## 工作流权威来源

**SKILL.md 是规范**。修改任何运行时行为（启动命令、审批模式、Enter 时序、知识库读取规则）必须同步更新 SKILL.md，否则 OpenClaw 在用户机器上跑的还是旧逻辑。

`workflows/standard_task.md` 是 SKILL.md 的展开版，两者**必须保持一致**。改了 SKILL.md 的步骤，一定回头校对 workflows/。

## 修改约束（不要破坏的硬规则）

| 约束 | 原因 |
|------|------|
| `tmux send-keys` 文本和 `Enter` **必须分两次**调用，中间 `sleep 1` | Claude Code TUI 一起收会吞 Enter，不会提交。这是踩过的坑，写死的规则 |
| 启动 Claude Code 前必须 `unset CLAUDECODE` | 防止 Claude Code 检测到嵌套环境拒启动（已在 `start_claude.sh` 做了） |
| `--dangerously-skip-permissions` 只用于 `-p`（print）模式 | 交互模式里不被支持，要改权限走 `permissions.allow` |
| Hook 脚本里不要 `print` / `stderr` 大量输出 | Claude Code Stop hook 的 stdout/stderr 会回灌到 Claude Code 上下文，输出走 `/tmp/claude_notify_log.txt` |
| 不在 OpenClaw 的 workspace 目录里启 Claude Code，也不在 OpenClaw live 仓库里 `git checkout` | 会破坏 OpenClaw 自身运行环境 |
| Stop hook 的 JSON 字段是 `last_assistant_message`（下划线） | 不是 Codex 时代的连字符；从老 codex 代码迁移时容易踩坑 |
| `pane_monitor.sh` 的关键词集合是经验值 | 改之前先确认 Claude Code 最新版的权限提示用语没变 |

## 环境变量约定

脚本统一用 `CLAUDE_AGENT_*`，并向后兼容 `CODEX_AGENT_*`（方便老用户迁移）。新代码引入新变量时必须**两套同时支持**，参考 `on_complete.py` 和 `pane_monitor.sh` 顶部的 fallback 写法：

```python
CHAT_ID = os.environ.get("CLAUDE_AGENT_CHAT_ID",
          os.environ.get("CODEX_AGENT_CHAT_ID", "YOUR_CHAT_ID"))
```

必需变量：`CLAUDE_AGENT_CHAT_ID` / `CLAUDE_AGENT_CHANNEL` / `CLAUDE_AGENT_ACCOUNT` / `CLAUDE_AGENT_NAME`。

`on_complete.py` 通过 `~/.claude/settings.json` 的 `env` 字段拿到这些（Claude Code 注入 hook 进程）。`pane_monitor.sh` 是 tmux 独立进程，要从 shell rc（`.bashrc` / `.zshrc`）拿。两条注入路径**都要记得测**。

## 常用本地操作

仓库本身没有构建/测试。手动验证就跑脚本：

```bash
# 语法检查（无副作用）
bash -n hooks/start_claude.sh hooks/stop_claude.sh hooks/pane_monitor.sh
python3 -m py_compile hooks/on_complete.py

# 模拟 Stop hook 调用
echo '{"session_id":"test","hook_event_name":"Stop","cwd":"/tmp","last_assistant_message":"hello"}' | python3 hooks/on_complete.py
# 看 /tmp/claude_notify_log.txt 是否记录

# 端到端冒烟（需要本机装了 claude + tmux + openclaw）
bash hooks/start_claude.sh test-session /tmp --auto
tmux send-keys -t test-session 'say hi'
sleep 1
tmux send-keys -t test-session Enter
# 等通知；然后清理
bash hooks/stop_claude.sh test-session
```

## 知识库同步规则

`knowledge/` 下的文档**会过时**。在文件顶部找"最后更新"日期，发现已经过期就触发 `workflows/knowledge_update.md` 流程：

1. 跑 `claude --version`，与 `state/version.txt` 比对
2. 抓 GitHub releases / 官方文档
3. 修改对应 knowledge 文件，新加项打 `[NEW]`，废弃打 `[DEPRECATED]`
4. 同步更新 `knowledge/changelog.md`、`state/version.txt`、`state/last_updated.txt`

不要在 SKILL.md 里塞 Claude Code 的功能说明 —— 应该放进对应的 `knowledge/*.md`，SKILL.md 只指明"用什么时去读哪个文件"。

## 提交规范

照搬已有 commit message 风格：中文 / 短 / 述事不带主语。看 `git log --oneline` 几条样例：

```
INSTALL.md: 修复安装路径，自动检测 workspace 目录
codex-agent → claude-agent: 完整迁移到 Claude Code CLI
通知通道改为环境变量 CODEX_AGENT_CHANNEL，支持所有 OpenClaw 通道
```

## 分支策略

- `main` 是发布分支
- 涛哥（即用户）日常工作的功能分支由调用方指定（例如本次 web session 用 `claude/claude-md-docs-*`）
- 远程：`origin` → GitHub `N1nEmAn/claude-agent`（README 中提到的克隆地址）

## 关键术语对照

跟用户 / OpenClaw / Claude Code 三方交互时容易混淆，钉一下：

| 词 | 指什么 |
|----|--------|
| **涛哥** | 真人用户（在 Telegram / 终端里下任务的那个人） |
| **OpenClaw / Agent** | AI agent 运行时，"项目经理"角色 |
| **Claude Code** | 被驱动的工具，"打工人"角色 |
| **skill** | 本仓库这种 OpenClaw 可加载的能力包 |
| **session** | 通常指 tmux session（`claude-<name>`），偶尔指 Claude Code 自己的会话（`--resume <id>`），看上下文区分 |
| **hook** | Claude Code 的事件钩子（PreToolUse / PostToolUse / Notification / Stop），**不是** Git hook |
