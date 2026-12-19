# TSK-165 验证任务稳定身份匹配与规模成本

Status: open
Priority: P2
Area: 数据层
Verification: unverified
Depends-On: TSK-155
Related: TSK-005, TSK-012, TSK-068

## 目标与来源

验证任务稳定身份匹配与规模成本

来源 · [D09 专项规格](../plans/2026-12-19-task-format-data-architecture-spec.md)

## 验收

同名、重复指纹、交换、移动编辑不重复分配，报告规模耗时及正确性；无证据不优化

## 进展

- 2026-12-19 登记。

## 专项实施交接

- 规格与验收 · [D09 / AC-D09](../plans/2026-12-19-task-format-data-architecture-spec.md)。
- 写入范围 · src/data-layer/taskIdentity.ts、tests/bench（测量证明后改实现）。
- 公开测试入口 · tests/taskIdentity.test.ts、tests/incrementalMatchesRescan.prop.test.ts；assignStableIds。
- 通过条件 · 同名、重复指纹、交换、移动编辑不重复分配，报告规模耗时及正确性；无证据不优化。
- 剩余阻塞与解除条件 · 身份契约完成。
- 证据 · 2026-12-19 专项调查及规格第 2、4 节。先复跑合成行为，临时调查测试未保留。本票交付尚未验证；桌面、触屏、外部插件按相关验收执行。
