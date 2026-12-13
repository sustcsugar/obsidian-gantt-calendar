# Issue tracker（双轨）

本仓库有意并行两套 issue：

| 轨道 | 位置 | 装什么 | 谁写 |
|---|---|---|---|
| 外部 | GitHub Issues（`sustcsugar/obsidian-gantt-calendar`） | 用户提的 issue、外部反馈 | 用户 / 维护者回复；skill 只读，除非明确要求发布 |
| 内部 | `docs/issues/`（本仓库） | 开发过程中自己发现的问题、性能债、重构项 | `to-spec` / `to-tickets` / 实现过程中随手记 |

两套**不做同步、不做镜像**。唯一的合法搬运是：用户 issue 内部立项时，本地建一条并在正文写 `Came from: #43`，GitHub 那条保持原样。

## 内部轨道（`docs/issues/`）

- 一个 issue 一个文件：`docs/issues/L-001-<slug>.md`，编号从 `001` 起，不复用。
- 索引：`docs/issues/README.md`，一行一条，列 ID / 标题 / 状态 / 领域 / 优先级 / 关联。
- 编号前缀 `L-` 是为了不和 GitHub 的全局 `#n` 撞号。引用时写 `L-003`；引用线上写 `#43`。
- 文件头三行固定：`Status:` / `Priority:` / `Area:`。状态词沿用 `triage-labels.md` 的五个角色（`needs-triage`、`needs-info`、`ready-for-agent`、`ready-for-human`、`wontfix`），加两个本地专用：`open`（已确认，待排期）、`done`。
- 正文四节：`## 问题`、`## 证据`、`## 验收`、`## 关联`。证据必须能复现（命令、文件行号、实测数字），验收必须可判定。
- 评论追加到文件末尾 `## Comments`，不新建文件。
- 关于 `TODO.md`：`TODO.md` 仍然是**会话进度与排序**的唯一入口；issue 文件是**可交付的单元**（能被指派、能有验收）。一条事项只有在"证据 + 验收"写得出时才该开 issue，其余留在 TODO。`TODO.md` 里引用时写 `L-00x`。

### Obsidian 注意事项

仓库位于 vault 的 `.obsidian/` 内，整个目录不被 Obsidian 索引，所以 `docs/issues/` 里的 `- [ ]` 不会变成插件里的任务。
**若将来把仓库移出 `.obsidian/`**，这些文件会进入 vault 扫描范围，届时必须避免行首任务复选框语法（改用表格或普通列表），否则会污染用户日历。

## 外部轨道（GitHub）

需要 `gh` CLI 且已认证。**当前这台机器未安装 `gh`**，外部轨道只可读不可写：

- 读：`gh issue list --state open --json number,title,body,labels,comments`
- 发布：`gh issue create --title "..." --body "..."` + `--label ready-for-agent`
- 标签：`needs-triage` / `needs-info` / `ready-for-agent` / `ready-for-human` / `wontfix`（缺失时 `gh label create`）

`gh` 不可用时的降级：不要假装发布成功。把内容写进 `docs/issues/` 并在标题注明 `[待同步 GitHub]`，等 `gh` 可用后再搬运。

## 各 skill 的写入目标

| Skill | 写哪里 |
|---|---|
| `to-spec` | 内部轨道：`docs/issues/L-00x-<slug>.md` 或 `docs/plans/`（长 spec）；外部只在明确要求时 |
| `to-tickets` | 内部轨道 |
| `triage` | 外部轨道（用户 issue 的标签与回复）；`gh` 不可用时只产出分析，不改标签 |
| `implement-spec` | 读内部轨道；完成后把 issue 改成 `Status: done` 并补 `## 结果` |
| `pr` | 只写 PR 描述，不发 issue |

## 发布前检查

- 外部：`gh repo view --json nameWithOwner` 确认是 `sustcsugar/obsidian-gantt-calendar`，不是 fork 的父仓库。
- 内部：新编号 = 现有最大编号 + 1，并同时在 `README.md` 加行。
