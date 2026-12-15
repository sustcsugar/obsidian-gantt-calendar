# TSK-011 数据链路性能改造（100× 目标）

Status: done
Priority: P1
Area: 性能
Closed: 2026-12-14

## 问题

大库（约 2500 个 Markdown 文件、7300 条任务行）下：改一条任务界面跳两下、甘特随任务数超线性变慢、切周/月先为看不见的任务排序。

## 证据

- spec：[docs/plans/2026-12-13-perf-100x-data-pipeline-spec.md](../plans/2026-12-13-perf-100x-data-pipeline-spec.md)
- 实现与实测：[perf-100x-2026-12-13.md](../archive/perf-100x-2026-12-13.md)
- 链路审查：[review-data-pipeline-2026-12-13.md](../archive/review-data-pipeline-2026-12-13.md)

## 验收

- spec 的 Testing Decisions 全部有对应用例或基准。
- 甘特增量 DOM 查询数不随任务数增长（`npm run bench:gantt`）。
- 窗口预筛与全库建模输出一致（`tests/timelineWindowPrefilter.test.ts`）。
- 一次写回的 store 提交数 = 1。

## 关联

- 2026-12-14 已合入 master（09f7df7），分支 `perf/100x-data-pipeline` 与 worktree 已清理
- T20 阶段交付与 T22 完成，后续 TSK-006 / TSK-008 / TSK-009 / TSK-010

## 迁移来源 · 2026-12-15

阶段交付已合入 09f7df7。T20 的排序次数复核另列，T22 有独立回归证据。

> **52** 性能改造合并进主检出（来源分支 `perf/100x-data-pipeline`，worktree 已可清理）：① 甘特增量沿用主检出 T31b 的实现（id→行/条索引 + 节点复用 + 行号索引），**分支版同名实现弃用**；② 周/日/月视图先按可见窗口裁剪再排序建模（新增 `taskTouchesRange`），10k 任务 10.01ms → 1.43ms，等价性由 `tests/timelineWindowPrefilter.test.ts` 3 例锁定；③ 写回链收敛：`refreshFile` 通知带 `filePath`（此前恒为 `undefined`，去重永不命中）、store 去重增加"逐项同对象"兜底、删除写回后多余的 `refreshTasks()`、甘特写回改走 `refreshFile`、`TaskCard` 勾选后不再空转刷新；④ 侧栏面板懒挂载。新增 `tests/bench/pipeline.bench.ts` 与 `npm run bench:pipeline`；文档 `docs/perf-100x-2026-12-13.md`、`docs/review-data-pipeline-2026-12-13.md`。验证：tsc 0 error、eslint 0 error/4 warning、472 用例全过、`npm run build` 通过。
>
> **I21** \| TSK-011 \| [数据链路性能改造（100× 目标）](TSK-011-perf-100x-data-pipeline.md) \| done \| P1 \| 性能 \| 2026-12-14 合入 master（09f7df7，分支与 worktree 已清理）；TODO T20 / T22 已完成；后续拆至 TSK-006 / TSK-008 / TSK-009 / TSK-010 \|
