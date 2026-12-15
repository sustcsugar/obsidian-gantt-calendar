# TSK-117 复核同名任务匹配和冲突时钟

Status: needs-triage
Priority: unknown
Area: 同步

## 目标与来源

复核同名任务匹配和冲突时钟

来源 · [report-full-review-2026-12-13 §5](../archive/report-full-review-2026-12-13.md)

## 验收

测试相似短标题、跨文件同名、双方分别改字段及时间顺序颠倒。歧义不得静默覆盖，比较 newest-win 与实际修改时间。

## 进展

- 2026-12-15 登记。
