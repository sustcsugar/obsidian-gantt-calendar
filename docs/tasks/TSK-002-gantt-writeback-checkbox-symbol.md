# TSK-002 甘特写回丢失 checkboxSymbol，自定义状态被抹平

Status: open
Priority: P0
Area: 写回
Aliases: T35

## 问题

甘特任务适配器没把 `checkboxSymbol` 带到甘特任务上，甘特路径写回时按默认符号落盘。自定义状态（如 `[a]`）经一次拖拽就变成 `[ ]`。

## 证据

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

## 进展

- 2026-12-15 · open → open · 适配器当前已传递 checkboxSymbol 和 sourceTask。保留直接拖动自定义状态任务的往返复验，避免与 TSK-065 的状态映射混淆。
