# TSK-057 迁移旧同步引擎

Status: open
Priority: unknown
Area: 同步
Aliases: T16
Verification: needs-regression
Related: TSK-056, TSK-066, TSK-120

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · needs-regression

- 原判断 · 旧同步引擎需要迁往统一编排。
- 观察与依据 · SyncSettingsBuilder.ts 的测试同步仍创建 FeishuTaskSync。syncManager.ts 的 applyRemoteChanges 只记录数量，未落盘。缺模拟双端迁移对照。
- 下一步 · 重放同一变更集，对照两端内容、mergeFields 冲突选择和重启后的版本，等价后决定切换时机。
- 去重 · 与 TSK-056, TSK-066, TSK-120 相关，验收目标独立。

[原改进计划](../plans/2026-10-12-full-improvement.md)

## 迁移来源 · 2026-12-15

> **126** T16 同步架构收敛：老引擎迁移至新框架

## 进展

- 2026-12-15 · open → open · 收敛验收需覆盖 applyRemoteChanges 的实际应用、versionTracker 重启持久化和 mergeFields 真实调用，不能仅保留函数定义。
