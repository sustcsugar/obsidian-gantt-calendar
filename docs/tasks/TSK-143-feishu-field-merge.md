# TSK-143 建立飞书字段快照与三方合并

Status: partial
Priority: P1
Area: 同步
Verification: needs-regression
Depends-On: TSK-142

## 目标与来源

建立飞书字段快照与三方合并

来源 · FS-04 A07-A08

## 验收

兼容旧状态和部分成功恢复，字段合并经确认

## 进展

- 2026-12-18 登记。

## 实施交接

[飞书同步规格](../plans/2026-12-18-feishu-sync-quality-spec.md)

FS-04 / A07-A08。写入范围：syncState、taskMapper、feishuTimeCodec、冲突规划与执行、测试及双语说明。先建立双方字段快照与旧记录保守迁移，注入部分成功、重启和清空测试。启用异字段自动合并前确认产品策略；未确认时可完成影子比较和快照。

- 2026-12-18 · 实施 · FS-04 用户已确认启用自动字段合并。版本化双端字段基线、旧状态等价迁移、未知版本拒绝、按字段最小补丁和部分成功检查点已实现；不同字段、同字段 local-win、无重复重启、链接保留测试通过。真实 API 普通优先级支持及设备待验。

## 双格式专项实施交接 · 2026-12-19

- 规格与验收 · [S01 / AC-S01](../plans/2026-12-19-task-format-data-architecture-spec.md)。
- 专项写入范围 · src/data-layer/feishu-sync/fieldBaseline.ts、FeishuTaskSync.ts、taskUpdater.ts（确需时）。
- 公开测试入口 · tests/feishuSync.test.ts、feishuSyncPlan.test.ts；同步实际入口。
- 通过条件 · 仅拉取 due 时两纯格式与混合任务的周期、标签、关系、未知字段及其他日期不变，精度按协议。
- 专项前置 · TSK-105。仅约束本节新增验收，原目标与历史证据继续适用。
- 剩余阻塞及解除 · TSK-105 先有无损写回；继续既有字段合并前置。
- 证据 · 专项调查与规格第 2、4 节，新增验收尚未实施，先补行为测试。
