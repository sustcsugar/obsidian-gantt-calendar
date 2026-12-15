# TSK-006 甘特全量渲染没有窗口化，节点与监听器数量与任务数线性增长

Status: done
Priority: P1
Area: 甘特
Aliases: T39
Closed: 2026-12-15

## 问题

全量 `render()` 清空重建：每行约 10 个 SVG 节点、每条约 9 个、每条 6 个监听器。2000 行量级是 4 万节点、1.6 万监听器，打开/重建一次就是数百毫秒。这也是本轮唯一没吃到 100× 的甘特路径。

## 证据

- jsdom 实测 N=600：192ms / 11244 节点 / 5413 监听器；N=200：81ms / 3804 节点 / 1813 监听器。
- `svgGanttRenderer.render()` 的 `container.empty()` + 逐行建树。
- 行 `foreignObject` 宽度写死 2000px，每行两个超宽子树参与布局。

## 验收

- N=2000 全量渲染节点数降到万级以内；`npm run bench:gantt` 的 nodes/listeners 同步下降；滚动时可见行正确。

## 关联

- 旧编号 T39
- perf-100x 报告 §4

## 结果

2026-12-15 完成行和日期列窗口化。`npm run bench:gantt` 通过，2 千、10 万、30 万行在同一 jsdom 视口均为 480 个节点、24 行，监听器 328–330 个。Chrome 三档共九次末行定位及 72 项滚动对齐检查通过。见[实测和边界](../archive/report-gantt-engine-2026-12-15.md)。增量插入随机等价性由 TSK-012 继续跟进。

## 迁移来源 · 2026-12-15

> **42** [T39 / TSK-006 甘特视口重构](../archive/report-gantt-engine-2026-12-15.md)。行和日期列按需挂载，支持分栏记忆、标题定位和搜索展开。Chrome 合成 30 万行首屏 24 行，按 ID 定位末行中位数 3.3 ms，滚动对齐 72/72。全量建模约 1 秒，T33 随机等价性验证另列。
>
> **I16** \| TSK-006 \| [甘特全量渲染没有窗口化，节点与监听器数量与任务数线性增长](TSK-006-gantt-full-render-no-windowing.md) \| done \| P1 \| 甘特 \| TODO T39（窗口化）, TSK-012（增量插入，另一条战线）, perf-100x 报告 §4 \|
