# 项目协作指引

[文档导航](docs/README.md)按意图查找现行规则和规格。涉及历史方案或缺陷，先查[方案时间线](docs/archive/timeline-2026-12-15.md#方案时间线)，再核对当前代码。旧操作指令和授权只适用于原会话。

处理用户反馈先查 [SUGAR 项目设置](.sugar/project.md)。仅当项目已启用且本次有记录写入授权时，按 sugar-assets 登记明确改进。只读、提问和讨论留在对话。开发按单独授权执行。

## 每次变更

1. 读完[当前任务](TODO.md)和相关详情。检查 `git status --short --untracked-files=all`、`git diff`、`git diff --cached`，保留已有改动。`npm run context` 可查看任务与验证概况。
2. 复用 TSK 编号，新增需求按[任务流程](docs/agents/task-tracker.md)登记。只改详情，运行 `npm run tasks -- sync` 更新两个索引。
3. 用合成笔记复现，先补行为测试，再改实现。运行 `npm run verify`，按[验收清单](docs/agents/validation.md)分别记录自动化、桌面和触屏结果。
4. 同步维护指引和文档。目录、命令、机制变更核对本页与[开发导航](docs/agents/development.md)。用户行为变化同步 [English](README.md) 和 [中文](README_zh.md)，两份内容双语对应；GitHub Release 说明同样双语，细则见[文档、提交与发布约定](docs/agents/development.md#文档提交与发布约定)。纯内部变更可在交付中说明无需更新的理由。
5. 结束前再读索引，记录实际证据与剩余步骤，验收达标才归档。最后运行 `npm run check:tasks` 和 `npm run check:docs`。

## 安全与审查

[example-vault](example-vault/00%20Start%20Here.md) 即体验库，构建和监听重建成功后自动同步插件。提交前核对课程引用、图谱、排期与配置白名单。破坏性测试仅在工具创建的验收库中进行。

- 禁止自动提交、推送、发布或回复外部议题。保护未提交内容、真实笔记与凭证。破坏性测试仅限工具创建的验收库。
- 所有后续提交信息必须使用英文（English commit messages only）。
- 双语文档与发布：README 更新同步英文与中文两份；GitHub Release 说明英文在前、`---` 分隔后接中文，条目一一对应；版本号与 tag 不带 `v` 前缀。细则见[文档、提交与发布约定](docs/agents/development.md#文档提交与发布约定)。
- 任务属性走 [updateTaskProperties](src/tasks/taskUpdater.ts)，关系走[层级写回](src/tasks/taskHierarchyUpdater.ts)。不得绕过保护直接拼改笔记。缓存和同步保留路径与行号，渲染身份仅在内存使用。
- 改甘特前看[聚合、筛选和绘制入口](docs/agents/development.md#按症状定位)。改 UI、样式或正则先看[静态规则与人工审查](docs/agents/development.md#静态规则与人工审查)。人工核对跨模块一致性、历史取舍与预期行为。
- 分诊查[标签](docs/agents/triage-labels.md)，术语和决策查[领域文档约定](docs/agents/domain.md)，迁移文档查[归档流程](docs/agents/documentation.md)。

## 主分支合并与装库交付

源码验证通过不等于装进库里的产物正确。合入主分支或把产物装进任何库前后，依次执行并记录结果：

1. `npm run build`，在同一检出产出 main.js、styles.css、manifest.json，记录三者的 SHA-256。
2. `npm run check:artifact`，确认样式表引用的每个侧栏包裹层都在 main.js 中输出，且 example-vault 副本与构建一致。此步已含在 `npm run verify` 的 gantt 与 full 范围内。
3. `npm run check:artifact -- --target "<目标插件目录>" --against .`，逐项核对目标目录的三个文件与本次构建一致。任一缺失或不符即停止，先查明差异再交付，不得先覆盖再核验。

不硬编码个人路径，命令由执行者传入目录。CI 只跑公开仓库，交付核验在本地完成。细则与原理见[构建产物与交付核验](docs/agents/validation.md#构建产物与交付核验)。
