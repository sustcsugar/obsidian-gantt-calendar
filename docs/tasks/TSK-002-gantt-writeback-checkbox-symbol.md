# TSK-002 验证甘特拖动和重扫保留自定义复选框符号

Status: done
Priority: P0
Area: 写回
Closed: 2026-12-15
Aliases: T35
Verification: verified
Related: TSK-001, TSK-064, TSK-065, TSK-105

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · verified

- 原判断 · 甘特拖动会把自定义符号改为空格。
- 观察与依据 · calendarHierarchy.test.ts 的 TSK-002 通过。待办筛选下将独立任务 [a] 整条右拖一格，原文 16–17 日变为 17–18 日，符号保留。重开后条色和勾选未变，日视图待办中可见且截止 18 日。
- 下一步 · 保留拖动回归，单独审查归档。配置映射和标签位置各由 TSK-065、TSK-105 跟进。
- 去重 · 与 TSK-001, TSK-064, TSK-065, TSK-105 相关，验收目标独立。

## 历史问题

甘特任务适配器没把 `checkboxSymbol` 带到甘特任务上，甘特路径写回时按默认符号落盘。自定义状态（如 `[a]`）经一次拖拽就变成 `[ ]`。

## 历史证据

- `taskDataAdapter.ts:104-116`：字段拷贝清单缺 `checkboxSymbol`（`feishuGuid` 同样缺）。
- 实测：`[a]` 任务经 `toGanttChartTask` 再写回后为 `[ ]`；上游刚加的保留逻辑因此被绕过。

## 验收

- 用例：`[a]` 任务经甘特改期写回后仍是 `[a]`，状态与筛选颜色不变。

## 关联

- 旧编号 T35
- TSK-001

## 迁移来源 · 2026-12-15

> **141** T35 P0 甘特写回补 `checkboxSymbol` ← TSK-002：`taskDataAdapter` 把 `checkboxSymbol` 带到甘特任务，自定义状态（如 `[a]`）拖拽后不被抹成 `[ ]`；与 T23 剩余项（`settings.taskStatuses` 进解析链）可同批
>
> **I12** \| TSK-002 \| [甘特写回丢失 checkboxSymbol，自定义状态被抹平](TSK-002-gantt-writeback-checkbox-symbol.md) \| open \| P0 \| 写回 \| TODO T35, TSK-001 \|

## 复核前进展

- 2026-12-15 · open → open · 适配器当前已传递 checkboxSymbol 和 sourceTask。保留直接拖动自定义状态任务的往返复验，避免与 TSK-065 的状态映射混淆。

## 进展

- 2026-12-15 · open → done · 在 77a197a 执行 npm test -- --runInBand tests/calendarHierarchy.test.ts -t TSK-002，合成笔记拖动用例通过。改期保留 [a]，重扫后勾选、条色与待办筛选不变。自定义状态映射仍由 [TSK-065](TSK-065-custom-status.md) 跟进。
