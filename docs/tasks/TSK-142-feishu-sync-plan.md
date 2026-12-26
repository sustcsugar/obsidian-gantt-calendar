# TSK-142 提取可重放的飞书同步规划与执行契约

Status: partial
Priority: P1
Area: 同步
Verification: needs-regression
Depends-On: TSK-140, TSK-141

## 目标与来源

提取可重放的飞书同步规划与执行契约

来源 · FS-03 A05-A06

## 验收

纯规划无副作用，恢复与方向契约保持等价

## 进展

- 2026-12-18 登记。

## 实施交接

[飞书同步规格](../plans/2026-12-18-feishu-sync-quality-spec.md)

FS-03 / A05-A06。写入范围：feishu-sync 规划及执行模块、现有引擎、tests/feishuSyncPlan.test.ts。固定快照重放应产生确定计划且零写 API；真实入口重放三方向、取消、恢复、分页与 POST 失败，逐项比对两端和状态。前置结果及写回契约已验收时就绪。

- 2026-12-18 · 实施 · FS-03 提取纯 matchTasks、planChanges、planPendingRecovery，缺失本地标记由执行器落盘。保留旧关联和创建恢复；已有关联推送也受过滤约束。三方向重放及状态无改写测试通过。仍需确认过滤导致同时合并暂停的 UX 和最终设备验收。

- 2026-12-20 · partial → partial · 2026-12-19 · 发现间歇失败：tests/feishuSync.test.ts 中“TSK-057 independent legacy and unified coordinator replay › compares response loss…”对比两次重放的 feishuUpdatedAt，同一代码连续两次运行一次通过一次失败（相差数毫秒），疑为重放使用真实 Date.now()。建议测试注入固定时钟或比较时忽略该字段；本次未改动，已记录以免误判为回归。

- 2026-12-25 · e10b372 的 tests/feishuSync.test.ts 随专项 Jest 运行通过，本轮未复现独立回放时间戳差 1 ms。保持既有间歇失败记录与复测范围，过滤暂停合并的 UX 和实际设备验收仍待完成。
