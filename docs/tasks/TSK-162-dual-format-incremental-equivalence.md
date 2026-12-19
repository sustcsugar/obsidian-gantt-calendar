# TSK-162 建立双格式与配置切换的增量重扫等价矩阵

Status: open
Priority: P1
Area: 数据层
Verification: needs-regression
Depends-On: TSK-154, TSK-156, TSK-157
Related: TSK-004, TSK-115

## 目标与来源

建立双格式与配置切换的增量重扫等价矩阵

来源 · [D01 专项规格](../plans/2026-12-19-task-format-data-architecture-spec.md)

## 验收

固定种子插删改、格式转换、禁用格式与未知字段；业务字段逐项与全扫一致，围栏与索引历史用例继续通过

## 进展

- 2026-12-19 登记。

## 专项实施交接

- 规格与验收 · [D01 / AC-D01](../plans/2026-12-19-task-format-data-architecture-spec.md)。
- 写入范围 · tests/incrementalMatchesRescan.prop.test.ts、MarkdownDataSource.ts（复现后确需修复）。
- 公开测试入口 · MarkdownDataSource.initialize/processFileModification 与独立 TaskRepository。
- 通过条件 · 固定种子插删改、格式转换、禁用格式与未知字段；业务字段逐项与全扫一致，围栏与索引历史用例继续通过。
- 剩余阻塞与解除条件 · 前置格式契约完成后执行；先保留现有 TSK-115 基线。
- 证据 · 2026-12-19 专项调查及规格第 2、4 节。先复跑合成行为，临时调查测试未保留。本票交付尚未验证；桌面、触屏、外部插件按相关验收执行。
