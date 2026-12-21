# TSK-057 迁移旧同步引擎

Status: done
Priority: P1
Area: 同步
Closed: 2026-12-19
Aliases: T16
Verification: verified
Related: TSK-056, TSK-066, TSK-120
Depends-On: TSK-142, TSK-143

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

## 2026-12-18 实施交接

[飞书同步规格](../plans/2026-12-18-feishu-sync-quality-spec.md) FS-05 / A09-A10。范围：syncManager、syncFactory、FeishuTaskSync、命令、设置入口、自动同步桥接、状态及 tests/feishuSyncMigration.test.ts。独立 fixture 重放旧与新，核对三方向、测试同步、重启和回滚。核对全部实际调用者后才切换。依赖规划及字段基线；待其通过验收。

- 2026-12-18 · 实施 · 手动、定时（复用命令）和设置测试使用 syncService，共享实际飞书引擎与状态；通用工厂不重复注册飞书，保留其他数据源。三方向直接入口与服务入口重放结果、请求、笔记及状态等价。通用 SyncManager 对其他数据源的 applyRemoteChanges 与 VersionTracker 未改，未把飞书迁入未验证的通用实现。后续需评估通用编排收敛并完成设备和真实账号验收。

- 2026-12-18 · 通用编排后续实施 · SyncManager 使用真实数据源 ID 调用写入、按方向和字段规则执行，拒绝缺失/歧义关联。MarkdownDataSource 通过任务写回保护更新，导入须指定已存在的 markdownTargetFile，生成持久 tid。VersionTracker 保存双方状态指纹、关联、版本与待确认创建，独立 vault 状态文件原子轮换。9 项通用编排用例及 3 项与飞书独立 fixture 的三方向首次/重启重放通过；合计专项 85 项。当前飞书服务与通用引擎仍分开，迁移对照覆盖新增和重启，真实 API 字段差异、设备和更复杂冲突等价尚待验收。最终全量验证另行记录。

- 2026-12-18 · 复核：共享 Markdown 数据源保留仓库事件处理器，跨实例版本存储互斥；写前带扫描快照并复核远端版本，未知创建结果拒绝重发。重新加载配置时释放原通用数据源。新增共享存储互斥测试（10 项通用测试、86 项联合测试）。

- 2026-12-19 · 引擎迁移 · 新增 FeishuSyncCoordinator，由 SyncManager.executeProtocol 统一执行加载、计划、应用、提交。命令、定时和设置测试经 syncService 切换生产入口，旧 FeishuTaskSync 兼容入口与新引擎共用 Vault 锁、v2 状态文件和协议写回实现。独立旧/新 fixture 比对三方向、测试同步、双端变更、同字段冲突、取消、响应丢失、部分成功、状态轮换失败、请求顺序及重启回滚；新增互斥用例，专项 4 套件 103 项通过，构建与静态检查通过。保留 partial 直至真实环境验收；目标清单待确认。

- 2026-12-19 · A09/A10 实施验收：补齐 remote-win/newest-win 与 local-win 独立对照，专项 4 套件 105 项通过。桌面 Obsidian 1.15.1 独立配置加载合成库及本地构建，状态栏识别 10/10 项，命令面板显示飞书任务双向同步。生产引擎切换已验收，实际远端端到端与触屏交由 TSK-144；不在真实 Vault 双写。

- 2026-12-19 · partial → done · A09/A10 已完成：统一编排入口切换，独立旧/新回放及共同互斥、回滚通过；专项 105 项。实际账号及触屏验收由 TSK-144 持续跟踪。

- 2026-12-21 · 回归稳定性 · TSK-057 重启重放用例固定 `Date.now()`，消除旧/新引擎顺序执行造成的毫秒级状态时间戳竞态；`npx jest tests/feishuSync.test.ts --runInBand` 84/84 通过。
