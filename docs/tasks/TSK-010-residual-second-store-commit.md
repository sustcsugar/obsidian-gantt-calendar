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
