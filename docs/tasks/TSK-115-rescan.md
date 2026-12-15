# TSK-115 补测重复重扫、初扫缺索引与增量差异

Status: needs-triage
Priority: unknown
Area: 数据层

## 目标与来源

补测重复重扫、初扫缺索引与增量差异

来源 · [report-full-review-2026-12-13 §3.4、§8.13](../archive/report-full-review-2026-12-13.md)

## 验收

验证连续刷新、空 listItems 后索引就绪、新增、删除、修改、位移和不变文件。重扫后与新建仓库比对任务集合和事件数。

## 进展

- 2026-12-15 登记。
