# TSK-104 为歧义任务字段提供行列诊断

Status: needs-triage
Priority: unknown
Area: 解析
Verification: unverified
Related: TSK-016, TSK-103

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · unverified

- 原判断 · 歧义字段需要行列诊断。
- 观察与依据 · taskHierarchy.ts 已识别重复 tid、断链和环，关系索引的错误数不能定位同一行重复 parent 的列。尚无列偏移约定。
- 下一步 · 确定位置按字符还是编辑器偏移计量，以中文和表情前缀测试非法日期、重复父引用及未闭合注释，读取前后比对原文。
- 去重 · 与 TSK-016, TSK-103 相关，验收目标独立。

## 目标与来源

为歧义任务字段提供行列诊断

来源 · [report-task-fields-2026-12-15 §4.2](../archive/report-task-fields-2026-12-15.md)

## 验收

覆盖重复 parent、非法日期、未闭合注释和嵌套值，定位到原文行列，读取不自动改写。

## 进展

- 2026-12-15 登记。
