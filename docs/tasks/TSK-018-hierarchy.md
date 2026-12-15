# TSK-018 父子契约与聚合落地并合入主线

Status: done
Priority: unknown
Area: 关系
Closed: 2026-12-15

## 迁移来源 · 2026-12-15

[设计记录](../plans/2026-11-27-task-hierarchy.md)

> **16** 任务父子关系——已合入 master（2026-12-15 fast-forward 至 c6796c3），待 Obsidian 真机验收
>
> **17** - 落地：`925d4bc` 功能（数据契约 tid/parentTid、悬浮提示父子区块、甘特分组折叠聚合、表单父任务选择、右键取消父子关系、`enableTaskHierarchy` 总开关）+ `c6796c3` 审查修正；rebase 解冲突 3 处（`GanttView.tsx` 删无引用 `refreshTasks`、`styles.css` 重新生成、`ganttRenderer.render.test` 改锁进度填充新语义）；验证 tsc 0 error、eslint 0 error/6 warning、Jest 50 套件 **585** 用例全过、`npm run build` 通过
>
> **18** - 已修（c6796c3）：① 甘特增量 diff 吞层级字段 → `isHierarchyDifferent` + 行序检测，挂父/取消父后甘特立即重排；② **视觉决策（用户拍板）**：任务条浅底 + 实色进度后置填充为新视觉，全局生效、不随 `enableTaskHierarchy` 回退（登记于方案文档实施记录第 5/6 条）；③ 父任务候选改排除自身 + 全部子孙、祖先可选（纯函数 `listParentCandidates`）；④ `hierarchyOrder` 对 `invalidParent`（重复任务当父）与索引根判定同口径
>
> **49** `dev/task-hierarchy` rebase 到 master（独立 worktree `<旧独立检出>`，提交 bb9a6e2 → **925d4bc**，未 push）：解 3 处冲突（GanttView 删无引用 `refreshTasks`；styles.css 重新生成；`ganttRenderer.render.test` 的完成态断言改为锁进度填充新语义）；合并后 tsc 0 error、eslint 0 error/6 warning、Jest 50 套件 **581** 用例全过、`npm run build` 通过；修复增量 diff 吞掉层级字段变化的缺口（c6796c3）
>
> **58** **任务父子关系 + 甘特聚合 P0–P4 实施**（分支 `dev/task-hierarchy`，已提交，待真机验收与合入 master）：13 项设计决策经用户确认后分五阶段落地
>
> **59** - P0 数据契约：`GCTask` 扩 `tid`/`parentTid`（解析期从 `%%[tid::]]`/`%%[parent::]]` 派生，两处解析入口）+ 新增 `taskMetadata.ts`（幂等 upsert/删除/保留键过滤/tid 生成）+ `taskHierarchyUpdater.ts`（懒写 tid、环检测、单父写入、按 tid 设置/清除）+ serializer 的 guid 分支两处历史缺陷修复（已有其它元数据时新增 guid 丢失、`feishuGuid:null` 清不掉）并补回归用例
>
> **60** - P1 派生索引与聚合：新增 `tasks/hierarchy/taskHierarchy.ts`（O(n)、断链/环/重复 tid/重复任务当父降级、4000 层深链不爆栈）与 `aggregate.ts`（等权叶子进度、显式优先的日期聚合），`calendarStore` 每次任务更新重算一次，全视图共享
>
> **61** - P2 悬浮提示面板：`buildTooltipSections` 增「父任务」「子任务」区块（子任务 >6 折叠、断链标红、可标注父被筛选隐藏），React 与命令式两套渲染端同步；metadata 段过滤 `tid`/`parent`
>
> **62** - P3 甘特图：父子整块排序（父被筛掉时子任务提顶层）、折叠（过滤行而非隐藏）、文本缩进、聚合条样式、进度填充修通（原矩形被主条盖住）、左列 `3/5` 徽标、父行 checkbox 禁用且不画拖拽手柄、折叠态存 store（会话内）
>
> **63** - P4 入口与设置：`ParentTaskSelector`（搜索选择）+ TaskFormModal「父任务」板块（父子关系与属性更新合并为一次写回）、右键「取消父子关系」（含撤销）、`enableTaskHierarchy` 总开关（默认开，关闭后回到平铺）
>
> **64** - 验证：`npx jest` 549 用例全过（新增 108）、`tsc --noEmit` 通过、`npx eslint src` 0 error（6 个既有 warning）、`npm run build` 成功
>
> **193** 任务父子关系 + 甘特聚合（2026-11-27 已实施，分支 dev/task-hierarchy，方案见 docs/plans/2026-11-27-task-hierarchy.md）
>
> **194** 需求分析与方案定稿（2026-11-27）：13 项设计决策经用户确认（子任务写 `%%[parent:: tid]%%`、tid 懒写入、children 运行时反查；单父/跨文件/拒环；进度=已完成叶子/叶子总数；甘特分组可折叠；显式日期优先；仅做数据层↔UI 契约）
