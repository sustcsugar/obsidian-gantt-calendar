# TSK-049 列表虚拟化与日期范围索引

Status: open
Priority: unknown
Area: 性能
Aliases: T7
Verification: unverified
Related: TSK-006, TSK-088, TSK-090

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · unverified

- 原判断 · 列表虚拟化和日期索引能降低大库成本。
- 观察与依据 · TaskView.tsx 按日期筛选再对 viewData.map 渲染。甘特窗口化已有单独测试，不能推断卡片列表的收益。
- 下一步 · 以万条任务对比日范围和全部范围的筛选耗时、首屏节点、滚动及键盘定位，分别决定是否引入索引和虚拟列表。
- 去重 · 与 TSK-006, TSK-088, TSK-090 相关，验收目标独立。

[原改进计划](../plans/2026-10-12-full-improvement.md)

## 迁移来源 · 2026-12-15

> **112** T7 列表虚拟化 + 日期范围索引（react-virtuoso + 日期桶索引）

## 进展

- 2026-12-15 · open → open · 先分别测量列表窗口化、日期范围索引和过滤成本。原计划与全量审查对引入虚拟列表依赖意见不同，暂不预选库。

## 双格式专项实施交接 · 2026-12-19

- 规格与验收 · [D12 / AC-D12](../plans/2026-12-19-task-format-data-architecture-spec.md)。
- 专项写入范围 · src/data-layer/TaskRepository.ts、任务列表/筛选与标签索引调用方；只有性能证据才改变索引。
- 公开测试入口 · tests/bench/pipeline.bench.ts、timelineWindowPrefilter.test.ts、合成仓库查询；getTasksByDateRange 等公开入口。
- 通过条件 · 日期范围、标签、关系、搜索与直接遍历等价，记录成本及内存，变更时索引同步。
- 专项前置 · TSK-166。仅约束本节新增验收，原目标与历史证据继续适用。
- 剩余阻塞及解除 · TSK-166 批量仓库提交契约；原列表虚拟化范围不变。
- 证据 · 专项调查与规格第 2、4 节，新增验收尚未实施，先补行为测试。
