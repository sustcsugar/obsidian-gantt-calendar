# TSK-108 评估折叠摘要缩影、拖动改挂与组移动

Status: needs-triage
Priority: unknown
Area: 甘特
Verification: unverified
Related: TSK-013, TSK-080

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · unverified

- 原判断 · 可选增强包括折叠缩影、拖动改挂和组移动。
- 观察与依据 · calendarHierarchy.test.ts 的 G04、G14 和 G01 证明现有摘要、改挂与独立勾选行为。没有整组改期时跨文件失败处理约定。
- 下一步 · 分别决定三项是否立项，组移动先给出部分写入失败的补偿和撤销验收，依赖顺延由 TSK-080 单列。
- 去重 · 与 TSK-013, TSK-080 相关，验收目标独立。

## 目标与来源

评估折叠摘要缩影、拖动改挂与组移动

来源 · [report-gantt-hierarchy-ux-review-2026-12-15 §6–7](../archive/report-gantt-hierarchy-ux-review-2026-12-15.md)

## 验收

逐项确认需求后再立项。组移动需先定义跨文件失败补偿和可验证撤销，完成自动化不改变现有独立勾选默认值。

## 进展

- 2026-12-15 登记。
