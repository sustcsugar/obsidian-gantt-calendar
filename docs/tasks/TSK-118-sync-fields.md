# TSK-118 核对飞书指纹与清空字段的双向语义

Status: needs-triage
Priority: unknown
Area: 同步
Verification: needs-regression
Related: TSK-056, TSK-117

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · needs-regression

- 原判断 · 指纹可能遗漏字段清空和恢复。
- 观察与依据 · FeishuTaskSync.ts 的 v2 哈希含描述、完成布尔值、优先级、三类日期及精度，未直接列出 tags 和自定义状态键。taskMapper.test.ts 未验证双向第二轮。
- 下一步 · 逐项只改标签、状态、日期清空和恢复完成，模拟推拉后再无改动同步一次，核对原文、远端载荷及更新数。
- 去重 · 与 TSK-056, TSK-117 相关，验收目标独立。

## 目标与来源

核对飞书指纹与清空字段的双向语义

来源 · [report-full-review-2026-12-13 §5](../archive/report-full-review-2026-12-13.md)

## 验收

逐项覆盖标签、状态、日期、完成恢复与字段清空。第二轮无修改不应产生伪更新。

## 进展

- 2026-12-15 登记。
