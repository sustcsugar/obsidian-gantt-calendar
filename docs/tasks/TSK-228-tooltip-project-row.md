# TSK-228 两个任务悬浮详情入口显示所属项目

Status: partial
Priority: P1
Area: 视图
Verification: needs-regression
Depends-On: TSK-225
Related: TSK-226
SPEC: SPEC-002 R06 · REQ-03 / AC-03

## 目标与来源

两个任务悬浮详情入口显示所属项目

来源 · SPEC-001/002 R01-R06（2026-12-26 主人授权开发 R01–R06）

## 输入与输出

- 输入：任务及其项目索引（`plugin.projects` 快照）。
- 输出：React `TooltipProvider` 与命令式 `TooltipManager` 两个入口均在悬浮详情中显示一行「项目」：有归属显示短名（title 为完整路径）；`none` 不渲染该行；`:missing`/`:conflict` 显示现有警告标签。独立于卡片项目开关。

## 确切改动文件

- `src/components/tooltip/tooltipSections.ts`：`buildTooltipSections` 新增可选 `project?: (task)=>{name,path?,warning?}` 上下文，插入「时间」之后；更新分组顺序注释。
- `src/ui/components/TooltipProvider.tsx`、`src/utils/tooltipManager.ts`：从 `plugin.projects.snapshot()` + `membership` 构造项目上下文。
- `src/i18n/locales/en.json`、`zh.json`：`taskCard.project`。
- `src/components/tooltip/__tests__/tooltipSections.test.ts`：新增用例。

## 禁止范围

不读 `config.showProject`；不改悬浮定位、延迟与跟随逻辑；不改 `ProjectBadge`。

## 前置依赖

TSK-225。

## 怎样算完成

1. `npx jest src/components/tooltip/__tests__/tooltipSections.test.ts` 通过：有归属出一行；`none` 无行；告警 id 带告警类；无项目上下文时输出与改动前完全一致。
2. 人工：关闭任一组卡片项目列后悬停仍显示项目行；两张不同项目卡片切换悬停，项目随任务更新。

## 进展

- 2026-12-26 · needs-triage → partial · 2026-12-26 已实现：tooltipSections 新增 TooltipProjectContext，React TooltipProvider 与命令式 TooltipManager 两个入口均传入 projectSummary，独立于卡片开关。tooltip 测试 15/15。待人工：关闭卡片项目列后悬停仍显示、两卡片切换。
