# L-002 甘特写回丢失 checkboxSymbol，自定义状态被抹平

Status: open
Priority: P0
Area: 写回

## 问题

甘特任务适配器没把 `checkboxSymbol` 带到甘特任务上，甘特路径写回时按默认符号落盘。自定义状态（如 `[a]`）经一次拖拽就变成 `[ ]`。

## 证据

- `taskDataAdapter.ts:104-116`：字段拷贝清单缺 `checkboxSymbol`（`feishuGuid` 同样缺）。
- 实测：`[a]` 任务经 `toGanttChartTask` 再写回后为 `[ ]`；上游刚加的保留逻辑因此被绕过。

## 验收

- 用例：`[a]` 任务经甘特改期写回后仍是 `[a]`，状态与筛选颜色不变。

## 关联

- TODO T35
- L-001
