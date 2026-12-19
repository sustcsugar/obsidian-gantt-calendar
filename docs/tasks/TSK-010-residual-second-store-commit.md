# TSK-010 核实命令和表单保存的实际提交次数

Status: open
Priority: P2
Area: 写回
Aliases: T42
Verification: needs-regression
Related: TSK-001, TSK-048

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · needs-regression

- 原判断 · 命令和表单保存各多提交一次。
- 观察与依据 · setPriority.ts 写回后调用 refreshTaskView 和 onRefresh，TaskFormModal.tsx 保留 onSuccess。calendarStore.ts 的任务更新已有相同内容短路。回调数无法推出实际提交数。
- 下一步 · 单次右键改优先级、表单保存及拖动分别记录订阅通知与 React 提交次数，分离关闭弹窗本身的开销。
- 去重 · 与 TSK-001, TSK-048 相关，验收目标独立。

## 历史问题

写回链已收敛为一次提交，但右键命令与表单保存仍在 `refreshFile` 之后调用 `onRefresh`/`onSuccess`，触发一次只有 `updateSeq++` 的空转刷新。

## 历史证据

- `setPriority.ts:29` 等 6 个命令、`TaskFormModal.tsx:289` 的 `onSuccess()`。
- `calendarStore.ts` 的 `refreshTasks` 只自增序号，不换数据。

## 验收

- 一次表单保存 / 一次右键命令的 store 提交计数 = 1（与拖拽一致）。

## 关联

- TSK-001
- perf-100x 报告 §2.3

## 迁移来源 · 2026-12-15

> **147** T42 P2 命令/表单路径残留空转刷新 ← TSK-010：右键命令与表单保存后的 `onRefresh`/`onSuccess` 不再触发只有 `updateSeq++` 的刷新
>
> **I20** \| TSK-010 \| [命令与表单路径仍残留一次多余提交](TSK-010-residual-second-store-commit.md) \| open \| P2 \| 写回 \| TODO T42, TSK-001, perf-100x 报告 §2.3 \|

## 双格式专项实施交接 · 2026-12-19

- 规格与验收 · [A02 / AC-A02](../plans/2026-12-19-task-format-data-architecture-spec.md)。
- 专项写入范围 · src/tasks/refreshAfterSave.ts、src/TaskStore.ts、calendarStore.ts、命令/表单与移动端调用方。
- 公开测试入口 · tests/taskUpdater.test.ts、calendarHierarchy.test.ts、mobileV3.test.ts；实际保存入口。
- 通过条件 · 落盘后注入 refresh 失败，只重试读取、不再提交或生成周期实例；区分已保存待刷新与未提交，记录通知及 React 提交数。
- 专项前置 · TSK-160、TSK-166。仅约束本节新增验收，原目标与历史证据继续适用。
- 剩余阻塞及解除 · TSK-160/166 为新增一致性验收的前置，原有计数调查可先做。
- 证据 · 专项调查与规格第 2、4 节，新增验收尚未实施，先补行为测试。
