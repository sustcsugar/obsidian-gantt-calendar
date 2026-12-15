# TSK-057 迁移旧同步引擎

Status: open
Priority: unknown
Area: 同步
Aliases: T16

## 下一步与验收

按下方目标核对行为与验收条件，记录复现或验证结果。

[原改进计划](../plans/2026-10-12-full-improvement.md)

## 迁移来源 · 2026-12-15

> **126** T16 同步架构收敛：老引擎迁移至新框架

## 进展

- 2026-12-15 · open → open · 收敛验收需覆盖 applyRemoteChanges 的实际应用、versionTracker 重启持久化和 mergeFields 真实调用，不能仅保留函数定义。
