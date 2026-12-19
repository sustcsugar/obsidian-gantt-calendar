# TSK-103 统一任务字段检测、提取与清理规则

Status: partial
Priority: P1
Area: 解析
Verification: needs-regression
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

- 2026-12-19 · [双格式及任务数据架构规格（草案）](../plans/2026-12-19-task-format-data-architecture-spec.md) F01–F04、W01 衔接本任务，正式拆票前核对验收与待决项。

## 双格式专项实施交接 · 2026-12-19

- 规格与验收 · [F01 F02 / AC-F01、AC-F02](../plans/2026-12-19-task-format-data-architecture-spec.md)。
- 专项写入范围 · src/utils/RegularExpressions.ts、src/tasks/taskSerializerSymbols.ts、taskParser/step3.ts、step4.ts、utils.ts、taskSerializer.ts。
- 公开测试入口 · tests/step3.test.ts、step4.test.ts、taskFieldContract.test.ts、serializer-roundtrip.test.ts；解析和序列化公开入口。
- 通过条件 · 六日期、优先级、周期及别名通过同一字段定义检测、提取、清理和输出；priorityLevelToDataview(high) 实际输出 [priority:: high]；原有往返保持。
- 专项前置 · 无。仅约束本节新增验收，原目标与历史证据继续适用。
- 剩余阻塞及解除 · 无；先固化现行纯格式基线；Q1 冲突策略由 TSK-157，Q3 ISO 由 TSK-104 确认。
- 证据 · 专项调查与规格第 2、4 节，新增验收尚未实施，先补行为测试。

- 2026-12-19 · ready-for-agent → partial · F02 完成：priorityLevelToDataview 原直接返回 Tasks emoji 符号表（high→'⏫'），违反自身文档契约；改为返回 `[priority:: level]`，与 taskSerializer 的 Dataview 分支逐字一致。tests/serializer-roundtrip.test.ts 新增 19 例（六级别转换与序列化器实际输出逐字一致且不含 emoji、六级别可被 Dataview/Tasks 解析入口读回、六日期 Tasks→Dataview→再读回同一日期、high 两次往返语义不变），修复前 12 例转换/读回失败，修复后 33/33 通过。注意序列化器不输出列表符，测试重解析时需拼接 '- '。F01 共享字段定义（检测/提取/清理/输出同源）尚未实施：下一步从 RegularExpressions.ts、taskSerializerSymbols.ts 与 taskParser step3/step4/utils 的符号差异清单开始，先固化纯格式基线。验收范围：F02 自动化 ✓；桌面/触屏/远端不涉及。
