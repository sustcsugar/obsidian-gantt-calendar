# L-010 命令与表单路径仍残留一次多余提交

Status: open
Priority: P2
Area: 写回

## 问题

写回链已收敛为一次提交，但右键命令与表单保存仍在 `refreshFile` 之后调用 `onRefresh`/`onSuccess`，触发一次只有 `updateSeq++` 的空转刷新。

## 证据

- `setPriority.ts:29` 等 6 个命令、`TaskFormModal.tsx:289` 的 `onSuccess()`。
- `calendarStore.ts` 的 `refreshTasks` 只自增序号，不换数据。

## 验收

- 一次表单保存 / 一次右键命令的 store 提交计数 = 1（与拖拽一致）。

## 关联

- L-001
- perf-100x 报告 §2.3
