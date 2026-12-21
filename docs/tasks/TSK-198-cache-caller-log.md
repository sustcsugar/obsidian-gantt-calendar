# TSK-198 在任务缓存日志中标明调用方

Status: in-progress
Priority: P2
Area: 工程
Verification: unverified

## 目标与来源

在任务缓存日志中标明调用方

来源 · TSK-139 日志排查反馈

## 验收

TaskStore 缓存命中与重建日志显示明确调用方；无法显式标注时回退到调用栈，且关闭调试模式时不采集调用栈

## 进展

- 2026-12-21 登记。

- 2026-12-21 · needs-triage → in-progress · 已确认多次 Returning cached tasks 来自不同订阅者与刷新路径，下一步先补日志调用方的回归测试，再实现显式标签和调用栈回退。

- 2026-12-21 · in-progress → in-progress · 已实现：TaskStore.getAllTasks 支持显式调用方标签，未标注时仅在开发者模式下从调用栈提取最近两帧；所有生产调用点传入模块与操作标签。新增 tests/taskStoreCallerLog.test.ts 覆盖显式标签、调用栈回退和关闭调试不采集堆栈；定向 Jest 与 tsc 通过，待全量 verify。

- 2026-12-21 · in-progress → in-progress · 定向验证通过：tests/taskStoreCallerLog.test.ts 3 项与 tests/taskPanel.test.ts 9 项全绿，tsc --noEmit 与 eslint（logger.ts、TaskStore.ts、新测试）通过；npm run verify 中 check:tasks、check:docs、check:moves、lint、check:rules、build、check:tools、check:verify 通过，单测 73/74 套通过，仅既有 tests/feishuSync.test.ts 的 TSK-057 独立回放用例失败（persisted.feishuUpdatedAt 相差 1ms，源于 FeishuTaskSync 持久化时取 Date.now()，与本次改动文件无关）。剩余：待该既有时间戳用例不再阻塞后重跑全量 verify，并在 Obsidian 桌面控制台确认日志标注可读性。
