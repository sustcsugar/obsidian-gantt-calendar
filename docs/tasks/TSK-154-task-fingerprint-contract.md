# TSK-154 让复选框原文变化的增量结果与重扫一致

Status: done
Priority: P1
Area: 数据层
Verification: verified
Closed: 2026-12-19
Related: TSK-002, TSK-065, TSK-115

## 目标与来源

让复选框原文变化的增量结果与重扫一致

来源 · [D08 专项规格](../plans/2026-12-19-task-format-data-architecture-spec.md)

## 验收

[X] 改 [x] 后增量和独立全扫 checkboxSymbol 一致；自定义状态、精度及隐藏元数据差异同样发布

## 进展

- 2026-12-19 登记。

## 专项实施交接

- 规格与验收 · [D08 / AC-D08](../plans/2026-12-19-task-format-data-architecture-spec.md)。
- 写入范围 · src/data-layer/taskIdentity.ts、MarkdownDataSource.ts（确需时）。
- 公开测试入口 · tests/incrementalMatchesRescan.prop.test.ts、tests/taskIdentity.test.ts；processFileModification。
- 通过条件 · [X] 改 [x] 后增量和独立全扫 checkboxSymbol 一致；自定义状态、精度及隐藏元数据差异同样发布。
- 剩余阻塞与解除条件 · 无。调查已复现。
- 证据 · 2026-12-19 专项调查及规格第 2、4 节。先复跑合成行为，临时调查测试未保留。本票交付尚未验证；桌面、触屏、外部插件按相关验收执行。

- 2026-12-19 · ready-for-agent → done · 实施完成。根因：生产路径的 task.content 不含 `- [x] ` 前缀，[X]→[x] 时 content/completed/status 全部不变，指纹相同导致增量路径不发任何事件，仓库永远留着旧符号。src/data-layer/taskIdentity.ts fingerprintTask 显式加入 checkboxSymbol、tags、tid、parentTid、feishuGuid。tests/taskIdentity.test.ts 新增 3 例（符号差异改变指纹、消费者字段差异改变指纹、仅改符号仍沿用 stableId）；tests/incrementalMatchesRescan.prop.test.ts 新增 2 例（[X]→[x] 与自定义状态 !→[/] 增量==全扫且只发一次 task:updated），修复前集成用例失败（仓库仍为 X），修复后通过。全量 Jest 73 套 920 例通过（含随机编辑序列的增量==全扫属性测试）。验收范围：自动化 ✓；桌面/触屏/远端不涉及。
