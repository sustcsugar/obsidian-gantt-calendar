# 飞书同步可靠性与架构收敛实施规格

日期 · 2026-12-18。基线 · 7c010ba。实施分支 · plan/feishu-sync-quality。

## 1. 目标与范围

手动、定时、设置测试同步复用一套可观察的同步契约。优先解决错误计数、写回身份和并发，再提取可独立测试的规划与执行边界，最后验证并收敛引擎。保持现有用户配置、任务格式和状态文件兼容。范围包括飞书 Task v2，其他 API、CalDAV、甘特绘制及全库通用重构另行处理。

依据为 [历史时间线](../archive/timeline-2026-12-15.md)、[飞书算法](../archive/feishu-sync-algorithm.md) 以及 [TSK-056](../tasks/TSK-056-sync-tests.md)、[TSK-066](../tasks/TSK-066-sync-safety.md)、[TSK-116](../tasks/TSK-116-sync-retry.md)、[TSK-117](../tasks/TSK-117-sync-match.md)、[TSK-118](../tasks/TSK-118-sync-fields.md)。这些任务的自动化结论继续有效，新增行为须单独验证。真实账号、桌面和触屏没有新增验收证据。

## 2. 需求与现状证据

| 编号 | 当前证据 | 目标 |
|---|---|---|
| FS-01 | FeishuTaskSync.pushCreate/pushUpdate 混合日期精度时返回 void，sync/testSync 继续记录 success:true，resolveConflict 还增加 conflicted | 执行结果、统计、UI 三者一致 |
| FS-02 | updateObsidianTaskLine 丢弃 updateTaskProperties 的返回值，rereadTask 在 GUID 失败后按同一行或同名选首条 | 使用原子写回返回的任务及严格身份，拒绝歧义和过期计划 |
| FS-03 | runSync、runTestSync、reconcileTasks、detectMatchedChange、applyChange 同属引擎，匹配阶段还执行恢复写入 | 将纯规划与副作用分开，统一方向、过滤、取消和恢复 |
| FS-04 | SyncRecord 只有 v2 本地指纹、远端更新时间及完成标记；resolveConflict 按整任务策略选择 | 保存可比较的字段基线，识别两端独立修改；保守兼容旧记录 |
| FS-05 | SyncSettingsBuilder 和命令各自创建引擎；SyncManager.applyRemoteChanges 未完整落盘，VersionTracker 无重启证明 | 设置、手动、自动统一调用编排服务；以双引擎重放验证切换 |
| FS-06 | 现有模拟服务测试主要覆盖历史行为 | 建立可重复的合成笔记、模拟 API、故障恢复和迁移验收闭环 |

## 3. 共同约束与数据契约

- 本地身份优先 GUID、已存在的 tid 加文件路径以及唯一可证实的关联。filePath:lineNumber 用作定位，行号不是唯一身份。渲染 stableId 不持久化。未关联首次匹配继续遵守两端唯一完整标题和归一化碰撞拒绝规则。
- 每次执行按 Vault 互斥，取消后禁止启动下一项 I/O；已开始且结果未知的请求必须保留恢复信息。只导入零远端写入，只导出零笔记写入。推送过滤适用于所有出站动作包括合并，未读文件和不完整分页不得判为删除。
- Pull 更新使用 updateTaskProperties 的 prepare 回调在原子变换内验证同步字段快照；只修改目标字段，保留其他原文、标签、parent、tid、周期和未知元数据。新增任务沿用 vault.process 围栏检查和 GUID 去重，返回刚插入的身份与内容凭据。
- 日期使用 feishuTimeCodec 的 day/time、分钟和本地日历日语义。缺省表示未更改，null 表示明确清除。完成状态和完成时间作为一组，日期与精度作为一组，恢复待办使用 completed_at='0'。混合精度沿用跳过策略。
- 飞书 summary 与本地 description 有有损转换，比较使用双方各自规范值。链接原文只在明确远端标题修改且选择拉取时更新。标签、自定义状态、计划日、父子关系、周期留本地。优先级的普通值恢复必须由 mapper 与模拟 API 契约确认，若远端能力未证实则隔离该字段并报告。
- pending 创建意图、existingGuids、exportedTid、missingLocal、墓碑以及 .bak/.tmp 原子保存协议持续兼容。远端已创建但响应丢失时禁止盲目重试 POST。

## 4. 目标架构和接口

以下为接口草案，实施时优先复用现有类型与模块，禁止在两个引擎复制业务规则。

```typescript
type SyncAction = 'push-create' | 'push-update' | 'pull-create' | 'pull-update' | 'conflict' | 'recover';
type ActionOutcome =
  | { status: 'applied'; direction: 'push' | 'pull'; guid: string }
  | { status: 'skipped'; reason: string }
  | { status: 'failed'; reason: string; uncertain?: boolean };

interface SyncPlan {
  actions: readonly PlannedAction[];
  rejected: readonly { identity: string; reason: string }[];
}
// PlannedAction 包含身份、预期本地同步字段快照、远端版本、
// 预期状态记录和目标字段补丁。明确 action 与 direction。
```

调用路径：

```mermaid
flowchart TD
  A[手动 定时 设置测试] --> B[同步服务及 Vault 互斥]
  B --> C[本地和远端快照]
  C --> D[纯匹配和变更规划]
  D --> E[方向过滤和冲突策略]
  E --> F[执行器和恢复]
  F --> G[Markdown 写回]
  F --> H[FeishuProvider]
  F --> I[SyncStateManager]
  F --> J[结果统计及进度]
```

### 4.1 FS-01 结果契约

将 push/pull/resolve 返回 ActionOutcome，集中聚合；仅 applied 增加对应方向计数，skipped 增加 skipped，failed 记录 errors。冲突计数表示已解决的冲突，跳过或失败不增加。保留原 success 字段供调用者兼容，skipped 必须显示明确原因且不得标成功。UI 设置与命令同口径，测试同步同样遵守。状态保存失败单独报告整轮错误，已发生的业务写入仍准确计数。

### 4.2 FS-02 任务写回事务

1. 从扫描快照构造字段补丁与预期身份。
2. updateTaskProperties.prepare 在锁内核对 latest；如果目标字段自扫描以来改变则拒写并留给下一轮；非目标本地字段依原文保留。
3. 使用返回的 GCTask 生成记录，区别实际写入内容和出站快照。删除 rereadTask 的宽松回退；必须重新读时，仅接受唯一 GUID 或可证明同一 tid，歧义即报错。拉取新增在 process 回调确认目标行并返回相应任务，避免读取后来被替换的行。
4. 避免远端更新覆盖扫描后出现的远端修改，若 API 不提供条件写入，则写前读取核对版本、最小字段补丁，记录仍存在的网络窗口。不能虚构 API CAS 能力。
5. 验收期模拟写入前插行、变更目标字段、写入后插入同名任务、GUID 重复、删除后同名重建。任何不确定不得为其他任务建立基线。

### 4.3 FS-03 可重放规划

将匹配、变化检测和出站过滤按顺序提取为纯函数，输入本地/远端快照、状态、方向、过滤器与明确时间；输出有序计划、拒绝原因、恢复操作，规划无文件和网络写入。恢复关联属于执行动作，与新增共用身份判定。先保持现有首次同步、删除保护及测试同步只新增的规则。共享执行器按操作验证方向、处理 abort、记录结果及状态；同一个计划只能在预期版本成立时执行。先对照现有引擎的请求序列、原文、返回统计与三轮状态，再移动入口。

### 4.4 FS-04 三方字段比较与迁移

在 SyncRecord 中增加可选版本化 fields，分别保存最后确认的本地和远端规范字段快照。允许老记录无 fields、保留 v2 指纹。禁止把旧哈希反解为字段。只在双方已确认等价或一次同步已成功确认时补齐字段快照。旧记录双端均改时按现有冲突策略保守处理，记录 fallback；未知或不合法版本拒写并保留旧文件。

| 本地变化 | 远端变化 | 计划 |
|---|---|---|
| 无 | 无 | 无更新 |
| 有 | 无 | 推送发生变化的字段 |
| 无 | 有 | 拉取发生变化的字段 |
| 有 | 有且领域字段不同 | 双向模式合并，先执行预期版本校验通过的各自补丁 |
| 有 | 同字段同规范值 | 确认等价并更新基线 |
| 有 | 同字段不同值 | local-win／remote-win 只决定冲突字段；newest-win 使用现有严格时钟条件，否则隔离 |

完成状态与时间、日期与精度分别整体比较；若合并后混合精度非法或超出 mapper 支持范围，整组拒绝并报告。单向模式只允许对应方向补丁。两端独立字段自动合并是本规格的产品行为变化，2026-12-18 用户确认启用字段级自动合并，沿用同字段冲突策略；双语说明随实现更新。合并两侧写入可能部分成功，逐侧确认基线或保存待恢复补丁及预期版本；重启使用真实两端值重放未完成侧，不重发已确认侧。失败时不得提前写入整组最终基线。

例：上轮标题 Alpha、截止 12-17，用户本地改标题 Local，飞书改截止 12-22。双向合并后两端均为 Local/12-22，第三轮零写入；同时改标题才应用所选策略。

### 4.5 FS-05 统一入口和迁移

命令、自动同步桥接、SyncSettingsBuilder 通过一个注入 Provider/状态/选项的服务执行 validate、sync、testSync；配置继续由 syncOptions 统一生成，UI 仅订阅状态、结果和取消。核实 SyncManager 实际调用者与其他数据源契约，保留兼容入口。先用相同独立 fixture 重放旧引擎与候选编排器，核对所有可见副作用；不得对同一真实 Vault 双写。补齐真实本地写回、VersionTracker 持久化（复用 SyncStateManager，避免两套版本真相）与冲突 resolver 的接合。通过验收后才切换飞书入口；老状态文件直接读取，策略扩展采用向后兼容字段；切回旧实现时保持现有 v2 字段和 pending 记录。禁止迁移期间无条件清空或重建关联。删除旧路径须确认其他调用者和测试覆盖。

## 5. 验收矩阵与测试准备

入口均使用内存 vault、模拟 Provider；HTTP 级用模拟 requestUrl。每条检查实际笔记内容、远端字段、请求数量、状态 JSON、结果和重新创建引擎后的下一轮。新增待修回归以 Jest test.failing 记录已知缺陷，修复时同一用例改为普通 test；新架构的未实现功能在对应票中先补普通红测。

| 验收编号 | 关联 | 操作与可观察条件 | 测试入口 |
|---|---|---|---|
| A01 | FS-01 | 混合精度 push-create、push-update、冲突及 testSync；零远端写入，skipped 正确，详情未标成功 | tests/feishuSync.test.ts |
| A02 | FS-01 | 成功、失败、取消、状态保存失败，聚合与请求数一致；对话框展示跳过原因 | 同上及 SyncResultDialog 渲染 |
| A03 | FS-02 | 拉取成功后插入同名行/行漂移，状态记录为真实写回任务，重启零串写；同步目标字段并发变更拒写 | tests/feishuSync.test.ts |
| A04 | FS-02 | Tasks/Dataview、CRLF、代码围栏、重复 GUID、同 tid 改名、身份不确定；无无关笔记变更 | 同上及 tests/taskUpdater.test.ts |
| A05 | FS-03 | 相同快照计划重复运行值相等，规划不调用任何写 API；方向、过滤、恢复、取消一致 | 新增 tests/feishuSyncPlan.test.ts |
| A06 | FS-03 | 429、分页失败、503 丢响应、状态保存失败、并发及墓碑，后续无重复创建 | tests/feishuSync.test.ts、tests/feishuProviderRetry.test.ts |
| A07 | FS-04 | 同值、单侧字段、异字段、同字段冲突三策略；本地专属字段保留，第三轮零重复请求 | tests/feishuSync.test.ts |
| A08 | FS-04 | 旧 v2、未知版本、字段清空、全天/午夜、部分成功与断电重启，状态不伪造 | 同上及 feishuTaskMapper、feishuTimeCodec 测试 |
| A09 | FS-05 | 独立 fixture 重放三方向和测试同步：笔记、远端、顺序、计数、状态及重启等价 | 新增 tests/feishuSyncMigration.test.ts |
| A10 | FS-05 | 设置／手动／定时同选项与互斥，取消生效，切换与回滚可读旧状态 | 同上及命令集成测试 |
| A11 | FS-06 | 自动化全量、合成库桌面和触屏分别记录，真实飞书另用隔离测试清单核对日期、恢复及三方向 | [验收清单](../agents/validation.md) |

执行：

```sh
npm test -- --runInBand tests/feishuSync.test.ts tests/feishuProviderRetry.test.ts tests/taskUpdater.test.ts
npm test -- --runInBand --testNamePattern=FS-
npm run verify
npm run check:tasks
npm run check:docs
```

真实飞书验收须有独立测试清单和明确授权；故障注入仅模拟环境。桌面和触屏使用合成验收库；记录版本、方向、请求数量、笔记内容、错误提示和重启结果。全量验证及设备证据按仓库验收规范独立登记。

## 6. 开发顺序和交接

1. FS-01 与 FS-02 可独立验收但共享引擎文件，串行集成。
2. FS-03 在两项正确性契约稳定后提取纯规划与执行边界。
3. FS-04 依赖规划、执行契约；新版字段语义先影子比对，确认用户行为变化后才启用。
4. FS-05 并行梳理入口，最后切换须依赖上述契约、回放等价和旧状态兼容。
5. FS-06 汇总所有验收，未取得设备或真实远端证据则保留待验证项。

规格与测试准备阶段不修改生产同步行为。对已完成的历史票仅引用现有证据。任务索引保留原 TSK-057、TSK-120，新增可单独验收的工作票。产品未提供的策略选择见 FS-04；其余可以自主实施。

| 实施票 | 验收 | 前置 | 就绪 |
|---|---|---|---|
| [TSK-140](../tasks/TSK-140-feishu-outcome.md) | FS-01 A01-A02 | 无 | ready-for-agent |
| [TSK-141](../tasks/TSK-141-feishu-write-identity.md) | FS-02 A03-A04 | 无 | ready-for-agent |
| [TSK-142](../tasks/TSK-142-feishu-sync-plan.md) | FS-03 A05-A06 | TSK-140, TSK-141 | 等前置 |
| [TSK-143](../tasks/TSK-143-feishu-field-merge.md) | FS-04 A07-A08 | TSK-142；合并策略确认 | 等前置 |
| [TSK-057](../tasks/TSK-057-sync-engine.md) | FS-05 A09-A10 | TSK-142, TSK-143 | 等前置 |
| [TSK-144](../tasks/TSK-144-feishu-sync-acceptance.md) | FS-06 A11 | TSK-057, TSK-143 | 等前置与设备资源 |

准备阶段复现证据（2026-12-18）：在合成 fixture 中临时将新增的四个 it.failing 改为 it，运行 FS- 筛选，四个均失败在预期行为：三条 skipped 操作仍 success:true；并发拉取实际 pulled=1，预期 0。已恢复预期失败标记，后续票修复后转普通回归。其余矩阵场景在对应票中先补测试，不能从预期失败用例推断修复已经完成。

## 2026-12-25 · 主线复核

当前主线的 tests/feishuSync.test.ts 通过专项复测，覆盖同步规划回放、并发拒写、字段合并和部分失败。FS-01～04 保留真实账号、普通优先级恢复、远端并发语义和宿主交互验收，统一由 TSK-140～144 跟踪。
