# TSK-225 统一项目名展示为路径末段去 .md

Status: done
Priority: P1
Area: 视图
Verification: verified
Closed: 2026-12-27
Related: TSK-226, TSK-228
SPEC: SPEC-002 R03 · REQ-01 / AC-01

## 目标与来源

统一项目名展示为路径末段去 .md

来源 · SPEC-001/002 R01-R06（2026-12-26 主人授权开发 R01–R06）

## 输入与输出

- 输入：项目索引中的项目路径，如 `200 project/Gantt calendar.md`；特殊 id `none`、`:conflict`、`:missing`。
- 输出：`projectName()` 返回末段 `Gantt calendar`；特殊 id 仍返回现有本地化标签。仅展示层变化。

## 确切改动文件

- `src/projects/model.ts`：`projectName` 取路径末段并去掉 `.md`。
- `src/projects/Scope.tsx`：`ProjectBadge` 的 `title` 改为完整路径（同名消歧），可见文字用短名。
- `tests/projectName.test.ts`：新增定向测试。

## 禁止范围

不改 `membership`、`index.byId`/`byPath`、`validId`、`parseBlock`、`taskUpdater`、`taskHierarchyUpdater` 及任何写回路径；不改 `actions.ts` 中的 `project.path` 来源值。

## 前置依赖

无，首个就绪票。

## 怎样算完成

1. `npx jest tests/projectName.test.ts` 通过：`a/b.md`→`b`，`a/b`→`b`，`none`/`:conflict` 保留标签。
2. 既有 `src/projects` 相关测试不回归。
3. 人工：合成任务绑定 `200 project/Gantt calendar.md`，卡片右侧显示 `Gantt calendar`；重开项目、重载后归属仍解析到原路径。

## 进展

- 2026-12-26 · needs-triage → partial · 2026-12-26 已实现：projectName 取末段去 .md，新增 projectPath/projectSummary；ProjectBadge title 为完整路径。定向测试 tests/projectName.test.ts 3/3，project*/mobileWorkspace 95/95 通过。待人工：AC-01 视图矩阵核对与重载归属。

- 2026-12-27 · R10 隔离 Obsidian 1.16.2，构建 72B098C6，CDP 桌面验收。在任务、日列表/时间线/全天、周时间线/全天、月日格/跨日条/+N 列表及侧栏两页检查短名。Alpha 显示 Gantt calendar，Delta 同名，徽章 title 分别保留 200 project 与 201 project 目录（省略 .md）。右键 Alpha → 项目 → 打开所属项目，打开 200 project/Gantt calendar.md。重载后文件、gc-a 索引路径和徽章一致。窄卡有省略，核对的是字段内容。 工作区证据目录 `.sugar/outputs/verify/r10-menu-72B098C6/`，见 matrix.json、more.json、project.json、reload.json。
