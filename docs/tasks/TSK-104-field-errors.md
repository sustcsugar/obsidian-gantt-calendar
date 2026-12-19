# TSK-104 为歧义任务字段提供行列诊断

Status: open
Priority: P1
Area: 解析
Verification: unverified
Depends-On: TSK-103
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

- 2026-12-19 · [双格式及任务数据架构规格（草案）](../plans/2026-12-19-task-format-data-architecture-spec.md) F05–F06、W01 衔接本任务，正式拆票前核对验收与待决项。

## 双格式专项实施交接 · 2026-12-19

- 规格与验收 · [F05 F06 / AC-F05、AC-F06](../plans/2026-12-19-task-format-data-architecture-spec.md)。
- 专项写入范围 · src/tasks/taskParser、src/dateUtils/timezone.ts、types.ts（确需时）、诊断入口。
- 公开测试入口 · tests/taskFieldContract.test.ts、tests/step4.test.ts；parseSingleTaskLine。
- 通过条件 · 重复同值/冲突/隐藏字段定位，非法日期不自动进位，明确午夜保持 time，原文不改。
- 专项前置 · TSK-103。仅约束本节新增验收，原目标与历史证据继续适用。
- 剩余阻塞及解除 · TSK-103 完成后，核心诊断可先实施；Q1 冲突排期和 Q3 ISO 扩展待确认，未确认输入诊断而不扩展。
- 证据 · 专项调查与规格第 2、4 节，新增验收尚未实施，先补行为测试。
