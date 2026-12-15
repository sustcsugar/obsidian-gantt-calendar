# TSK-106 测量并缩小批量变更的建模范围

Status: needs-triage
Priority: unknown
Area: 甘特
Verification: needs-regression
Related: TSK-012, TSK-107

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · needs-regression

- 原判断 · 批量编辑可能触发全量建模。
- 观察与依据 · GanttView.tsx 分开计算 expandedRows 和折叠投影。ganttRenderer.render.test.ts 验证 DOM 复用，未计入上游建模与长任务。
- 下一步 · 同规模分支分别批量改名、改期和跨树换父，测建模次数、主线程耗时，并逐行比对新旧祖先与全量结果。
- 去重 · 与 TSK-012, TSK-107 相关，验收目标独立。

## 目标与来源

测量并缩小批量变更的建模范围

来源 · [report-gantt-engine-2026-12-15 §6](../archive/report-gantt-engine-2026-12-15.md)

## 验收

对比纯标题、日期、跨分支改挂的重算次数和长任务。与全量模型逐行比对，覆盖旧祖先和新祖先。

## 进展

- 2026-12-15 登记。
