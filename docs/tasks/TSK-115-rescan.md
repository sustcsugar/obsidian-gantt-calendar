# TSK-115 补测重复重扫、初扫缺索引与增量差异

Status: needs-triage
Priority: unknown
Area: 数据层
Verification: needs-regression
Related: TSK-004, TSK-005, TSK-009, TSK-071

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · needs-regression

- 原判断 · 重复刷新、缺索引和增量结果可能不一致。
- 观察与依据 · taskRepositoryInitialLoad.test.ts 覆盖首次批量事件，incrementalMatchesRescan.prop.test.ts 核对仓库等价。TSK-004 已复现围栏差异，空索引稍后就绪仍无完整复验。
- 下一步 · 连续初始化两次，随后发布迟到索引和新增、位移、修改、删除，逐步与新仓库比对集合和通知数。围栏用例归 TSK-004。
- 去重 · 与 TSK-004, TSK-005, TSK-009, TSK-071 相关，验收目标独立。

## 目标与来源

补测重复重扫、初扫缺索引与增量差异

来源 · [report-full-review-2026-12-13 §3.4、§8.13](../archive/report-full-review-2026-12-13.md)

## 验收

验证连续刷新、空 listItems 后索引就绪、新增、删除、修改、位移和不变文件。重扫后与新建仓库比对任务集合和事件数。

## 进展

- 2026-12-15 登记。
