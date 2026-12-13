# 内部 issue 列表

本目录是**内部开发 issue**，与 GitHub 上的用户 issue 并行。规则见 `docs/agents/issue-tracker.md`。

- 编号 `L-00x`，与 GitHub 的 `#n` 不共用号段。
- 一行一条，新增时同时改本表。
- 状态词：`open` / `needs-triage` / `needs-info` / `ready-for-agent` / `ready-for-human` / `done` / `wontfix`。

| ID | 标题 | 状态 | 优先级 | 领域 | 关联 |
|---|---|---|---|---|---|
| L-001 | [写回基准用缓存对象，编辑器里的完成态被覆盖](L-001-writeback-base-cached-object.md) | open | P0 | 写回 | TODO T34, 写回链路 spec |
| L-002 | [甘特写回丢失 checkboxSymbol，自定义状态被抹平](L-002-gantt-writeback-checkbox-symbol.md) | open | P0 | 写回 | TODO T35, L-001 |
| L-003 | [撤销把原文当描述写回，标签与日期重复](L-003-undo-content-as-description.md) | open | P1 | 写回 | TODO T36 |
| L-004 | [modify 路径逐行扫描，代码块里的任务行被误纳](L-004-modify-path-scans-code-fences.md) | open | P1 | 解析 | TODO T38 |
| L-005 | [行号漂移让一次插行产生 k−1 条更新事件](L-005-line-drift-event-storm.md) | open | P1 | 数据层 | CLAUDE.md 的"任务身份跟行号走"决策（有意保持，改动需三处配套）, TODO 待开 |
| L-006 | [甘特全量渲染没有窗口化，节点与监听器数量与任务数线性增长](L-006-gantt-full-render-no-windowing.md) | open | P1 | 甘特 | TODO T31, perf-100x 报告 §4 |
| L-007 | [拖拽落点预览放在 React state，每跨一个吸附点整网格重渲](L-007-drag-preview-in-react-state.md) | open | P1 | 视图 | TODO T21b |
| L-008 | [月模型每个周行重扫全部任务，W×N](L-008-month-model-per-week-rescan.md) | open | P2 | 视图 | TODO T32 |
| L-009 | [解析入口无 mtime 门闩，无任务文件没有负缓存](L-009-parse-no-mtime-gate-no-negative-cache.md) | open | P2 | 数据层 | TODO T37, TODO T33 |
| L-010 | [命令与表单路径仍残留一次多余提交](L-010-residual-second-store-commit.md) | open | P2 | 写回 | L-001, perf-100x 报告 §2.3 |
| L-011 | [数据链路性能改造（100× 目标）](L-011-perf-100x-data-pipeline.md) | ready-for-agent | P1 | 性能 | 分支 `perf/100x-data-pipeline`（worktree `.worktrees/perf-100x`）, TODO T20 / T22（已完成），后续 L-006 / L-008 / L-009 / L-010 |
| L-012 | [甘特增量插入与身份一致性收口](L-012-gantt-incremental-insertion.md) | ready-for-agent | P1 | 甘特 | L-006（全量渲染未窗口化，另一条战线）, L-005（行号漂移事件风暴，身份改造的上游动机）, 前置已完成：T31a 稳定身份、T31b 按 ID 复用节点、T32 jsdom 渲染装置 |

## 尚未立项的候选（留在 TODO，等证据/验收写得出时再开）

- 五个视图各有一份 `findTaskById` 线性扫描与 `tasks.filter(!cancelled)` 副本（可合并为 store 级 `Map`）。
- `pruneTagFilters` 在循环内 `Array.from` 标签全集。
- `TaskView` 排序后又用内联比较器排一次；`new Date()` 在 memo 内跨零点冻结。
- `SidebarApp` 已懒挂载，但首次进入后的隐藏面板仍会随刷新重算（可再压）。
