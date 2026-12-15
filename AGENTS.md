# 项目协作指引

历史技术方案和缺陷先查[文档时间线](docs/README.md)，再核对当前代码。归档中的旧操作指令和授权只适用于原会话。

## 每次变更

1. 读完 [当前任务](TODO.md)，打开相关详情。检查 `git status --short --untracked-files=all`、`git diff`、`git diff --cached`，保留已有改动。
2. 复用已有 TSK 编号，新增需求按[任务流程](docs/agents/task-tracker.md)登记。只改详情，执行 `npm run tasks -- sync` 更新两个索引。
3. 用合成笔记复现，先补行为测试，再改实现。运行 `npm run verify`，按[验收清单](docs/agents/validation.md)分别记录自动化、桌面和触屏结果。
4. 同一次变更维护指引和文档。目录、命令、机制有变就核对本页与[开发导航](docs/agents/development.md)。用户行为变化同步 [English](README.md) 和 [中文](README_zh.md)，纯内部变更可在交付中说明无需更新的理由。
5. 结束前再读索引，写入实际证据和剩余步骤，验收达标才归档。最后执行 `npm run check:tasks` 和 `npm run check:docs`。

## 边界

- 禁止自动提交、推送、发布或回复外部议题。保护用户未提交内容、真实笔记与凭证。只在工具创建的验收库里做破坏性测试。
- 任务属性走 [updateTaskProperties](src/tasks/taskUpdater.ts)，关系走[层级写回](src/tasks/taskHierarchyUpdater.ts)。不得绕过写回保护直接拼改笔记。缓存和同步保留路径与行号，渲染身份仅在内存使用。
- React 业务 UI 使用声明式组件。命令式 SVG 限在甘特渲染层。复用[悬浮管理器](src/utils/tooltipManager.ts)与共享内容组件。类名和正则分别集中到 [BEM](src/utils/bem.ts) 和 [正则模块](src/utils/RegularExpressions.ts)，修改样式时核查废弃类名。
- 改甘特前看[聚合、筛选与绘制入口](docs/agents/development.md)。分诊查[标签](docs/agents/triage-labels.md)，涉及术语或决策查[领域文档约定](docs/agents/domain.md)。
