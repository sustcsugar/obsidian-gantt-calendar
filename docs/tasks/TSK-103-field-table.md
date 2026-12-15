# TSK-103 统一任务字段检测、提取与清理规则

Status: needs-triage
Priority: unknown
Area: 解析
Verification: unverified
Related: TSK-104, TSK-105, TSK-114

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · unverified

- 原判断 · 统一符号表可防止识别和清理规则分叉。
- 观察与依据 · step3.ts 做格式检测，step4.ts 解析日期，utils.ts 清理描述。taskFieldContract.test.ts 已覆盖混合字段，未决定别名冲突时的优先级。
- 下一步 · 先列检测、提取、清理及周期终止的符号差异，决定混用顺序，再测空值和相邻别名。
- 去重 · 与 TSK-104, TSK-105, TSK-114 相关，验收目标独立。

## 目标与来源

统一任务字段检测、提取与清理规则

来源 · [report-task-fields-2026-12-15 §4.1](../archive/report-task-fields-2026-12-15.md)

## 验收

从同一符号表生成检测、属性提取、标题清理和周期终止规则。逐字段测试单独、相邻、空值和混合别名。

## 进展

- 2026-12-15 登记。
