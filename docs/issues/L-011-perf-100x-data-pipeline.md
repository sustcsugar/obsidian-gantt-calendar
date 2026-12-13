# L-011 数据链路性能改造（100× 目标）

Status: ready-for-agent
Priority: P1
Area: 性能

## 问题

大库（约 2500 个 Markdown 文件、7300 条任务行）下：改一条任务界面跳两下、甘特随任务数超线性变慢、切周/月先为看不见的任务排序。

## 证据

- spec：[docs/plans/2026-12-13-perf-100x-data-pipeline-spec.md](../plans/2026-12-13-perf-100x-data-pipeline-spec.md)
- 实现与实测：[perf-100x-2026-12-13.md](../perf-100x-2026-12-13.md)
- 链路审查：[review-data-pipeline-2026-12-13.md](../review-data-pipeline-2026-12-13.md)

## 验收

- spec 的 Testing Decisions 全部有对应用例或基准。
- 甘特增量 DOM 查询数不随任务数增长（`npm run bench:gantt`）。
- 窗口预筛与全库建模输出一致（`tests/timelineWindowPrefilter.test.ts`）。
- 一次写回的 store 提交数 = 1。

## 关联

- 分支 `perf/100x-data-pipeline`（worktree `.worktrees/perf-100x`）
- TODO T20 / T22（已完成），后续 L-006 / L-008 / L-009 / L-010
