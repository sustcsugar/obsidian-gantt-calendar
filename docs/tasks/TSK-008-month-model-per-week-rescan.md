# TSK-008 月模型每个周行重扫全部任务，W×N

Status: open
Priority: P2
Area: 视图
Aliases: T41

## 问题

`buildMonthTimelineModel` 先分类一次，然后对月网格的每个周行都线性扫一遍全部 anchored 与 spans；5 个周行就是 5 倍全表。窗口预筛后单次已降到亚毫秒，但模型内部仍是二次结构。

## 证据

- `timelineModel.ts:796,804`（每个 week 内 `for (const a of anchored)` / `for (const s of spans)`）。
- 实测：5000 任务模型 3.06ms；其中每周边重扫约 3.5 万次判定。

## 验收

- 给 anchored 建 `dayKey→任务` 桶、spans 按覆盖周分桶；模型构建加计数器断言"每周只遍历桶"；5000 任务 < 1ms。

## 关联

- 旧编号 T32

## 迁移来源 · 2026-12-15

> **146** T41 P2 月模型按周行重扫 ← TSK-008：`buildMonthTimelineModel` 先按周分桶再建模，去掉 W×N
>
> **I18** \| TSK-008 \| [月模型每个周行重扫全部任务，W×N](TSK-008-month-model-per-week-rescan.md) \| open \| P2 \| 视图 \| TODO T41 \|
