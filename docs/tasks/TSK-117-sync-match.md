# TSK-117 复核同名任务匹配和冲突时钟

Status: needs-triage
Priority: unknown
Area: 同步
Verification: needs-regression
Related: TSK-056, TSK-116, TSK-118

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · needs-regression

- 原判断 · 同名匹配和 newest-win 时钟可能选错任务。
- 观察与依据 · FeishuTaskSync.ts 先按 GUID 后尝试模糊匹配，newest-win 比较远端 updated_at 和 lastSyncAt。缺双端分别改动的可观察覆盖结果。
- 下一步 · 模拟两文件同名和相似短标题，交换两端修改先后与时钟偏移，检查未匹配项和冲突选择，确认不会静默串写。
- 去重 · 与 TSK-056, TSK-116, TSK-118 相关，验收目标独立。

## 目标与来源

复核同名任务匹配和冲突时钟

来源 · [report-full-review-2026-12-13 §5](../archive/report-full-review-2026-12-13.md)

## 验收

测试相似短标题、跨文件同名、双方分别改字段及时间顺序颠倒。歧义不得静默覆盖，比较 newest-win 与实际修改时间。

## 进展

- 2026-12-15 登记。
