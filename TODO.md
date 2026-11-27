# TODO — 项目待办与进度追踪

> **会话规则（每次会话必读必做）**
> 1. **会话开始**：先读取本文件，了解进行中事项与上次进度
> 2. **会话中**：用户新提出的需求/功能/修复 → 及时追加到本文件对应章节
> 3. **会话结束**：将本次实际完成的事项标记为 `- [x]`，并移入「已完成」区注明日期
> 4. 遵守项目 Git 规则：**绝不自动 commit 或 push**

---

## 📌 进行中

### 任务父子关系——Obsidian 内手验（2026-11-27，代码已完成，待真机验收）
- [ ] 在真实 vault 建 3 层任务（含跨文件父子），确认：悬浮提示显示父/子且断链标红、甘特图父子成块可折叠、左列 `3/5` 徽标、父行 checkbox 置灰不可点、表单「父任务」可搜索选择并保存、右键「取消父子关系」可撤销
- [ ] 性能对照：3000 任务规模下切换视图/折叠是否明显卡顿（阈值：建索引 < 20ms）

---

## ✅ 已完成（按日期倒序）

### 2026-12-14
- [x] 性能改造合并进主检出（来源分支 `perf/100x-data-pipeline`，worktree 已可清理）：① 甘特增量沿用主检出 T31b 的实现（id→行/条索引 + 节点复用 + 行号索引），**分支版同名实现弃用**；② 周/日/月视图先按可见窗口裁剪再排序建模（新增 `taskTouchesRange`），10k 任务 10.01ms → 1.43ms，等价性由 `tests/timelineWindowPrefilter.test.ts` 3 例锁定；③ 写回链收敛：`refreshFile` 通知带 `filePath`（此前恒为 `undefined`，去重永不命中）、store 去重增加"逐项同对象"兜底、删除写回后多余的 `refreshTasks()`、甘特写回改走 `refreshFile`、`TaskCard` 勾选后不再空转刷新；④ 侧栏面板懒挂载。新增 `tests/bench/pipeline.bench.ts` 与 `npm run bench:pipeline`；文档 `docs/perf-100x-2026-12-13.md`、`docs/review-data-pipeline-2026-12-13.md`。验证：tsc 0 error、eslint 0 error/4 warning、472 用例全过、`npm run build` 通过。

### 2026-12-13
- [x] 全量审查（架构/性能/UI·UX/工程治理）：产出 `docs/report-full-review-2026-12-13.md`，含 5 个并行子审查的取证结论。实测口径：`tsc` 0 error、`eslint` 0 error/4 warning、441 用例全过、覆盖率行 29.6%（44 个文件从未加载）、产物 937,796B / gzip 266,401B；排序基准 `localeCompare` 92.16ms vs 提升 Collator 2.96ms（2000 条）。新发现 3 个 TODO 未记录的缺陷：① 行号漂移重配后缓存键与 `lineNumber` 分叉 → 重复任务（P0）② 状态符号解析/写入不对齐 → `[X]`/自定义符号被静默改写（P0）③ `feishu-sync/syncDirection` 设置引擎不读、`mergeFields` 死代码（P0/P1）。同步修正 `CLAUDE.md` 的用例数（270 → 441）。

### 2026-11-27
- [x] **任务父子关系 + 甘特聚合 P0–P4 实施**（分支 `dev/task-hierarchy`，已提交，待真机验收与合入 master）：13 项设计决策经用户确认后分五阶段落地
  - P0 数据契约：`GCTask` 扩 `tid`/`parentTid`（解析期从 `%%[tid::]]`/`%%[parent::]]` 派生，两处解析入口）+ 新增 `taskMetadata.ts`（幂等 upsert/删除/保留键过滤/tid 生成）+ `taskHierarchyUpdater.ts`（懒写 tid、环检测、单父写入、按 tid 设置/清除）+ serializer 的 guid 分支两处历史缺陷修复（已有其它元数据时新增 guid 丢失、`feishuGuid:null` 清不掉）并补回归用例
  - P1 派生索引与聚合：新增 `tasks/hierarchy/taskHierarchy.ts`（O(n)、断链/环/重复 tid/重复任务当父降级、4000 层深链不爆栈）与 `aggregate.ts`（等权叶子进度、显式优先的日期聚合），`calendarStore` 每次任务更新重算一次，全视图共享
  - P2 悬浮提示面板：`buildTooltipSections` 增「父任务」「子任务」区块（子任务 >6 折叠、断链标红、可标注父被筛选隐藏），React 与命令式两套渲染端同步；metadata 段过滤 `tid`/`parent`
  - P3 甘特图：父子整块排序（父被筛掉时子任务提顶层）、折叠（过滤行而非隐藏）、文本缩进、聚合条样式、进度填充修通（原矩形被主条盖住）、左列 `3/5` 徽标、父行 checkbox 禁用且不画拖拽手柄、折叠态存 store（会话内）
  - P4 入口与设置：`ParentTaskSelector`（搜索选择）+ TaskFormModal「父任务」板块（父子关系与属性更新合并为一次写回）、右键「取消父子关系」（含撤销）、`enableTaskHierarchy` 总开关（默认开，关闭后回到平铺）
  - 验证：`npx jest` 549 用例全过（新增 108）、`tsc --noEmit` 通过、`npx eslint src` 0 error（6 个既有 warning）、`npm run build` 成功

### 2026-11-17
- [x] GitHub issue 定期监控：新增 `scripts/check_github_issues.py`（抓取 issues 列表页内嵌 JSON，无需认证、规避 API 匿名限流）；创建 Harness 定时任务「检查 GitHub issue 并发送汇总」，每天 10:00（Asia/Shanghai）运行脚本并与历史对比汇总新增/有更新的 issue 到本会话。注：基线 11 个 open issues（#31/#34-#43）。11-18 追加：gh CLI 重新认证成功后，定时任务已切换为 `gh issue list`（认证限额 5000 次/小时），Python 脚本保留作后备。

### 2026-11-13
- [x] 移动端时间线触屏创建手势重做：按下不再立即显示蓝色预览、不再阻止滚动；长按 500ms 后才允许创建，长按后拖动为自定义区间、长按后不拖动为默认 1 小时区间，短按与普通滑动不创建任务；桌面鼠标路径（点击创建、拖拽选区、hover 预览）保持原样。新增共享模块 `src/ui/views/week/timelineTouchCreate.ts`（长按与抖动阈值、非被动 touchmove 滚动拦截、统一手势状态类型）；改造 `DayTimelineCanvas`（侧栏每日时间线 + 日视图）与 `WeekTimelineGrid` 的 DayColumn（周视图）；document 监听改用稳定包装函数统一解绑，避免 `touch-action: none` 残留导致画布无法滚动；两个画布补 user-select / touch-callout 禁用。新增 4 个 jsdom 回归用例；lint 0 error（4 个既有 warning）、tsc + build 通过、441 个 Jest 用例全过。

### 2026-10-27
- [x] dateFilterField 设置退场，单日期任务锚定改为内置回退链 due→scheduled→start：新增 resolveAnchorDateField（src/types.ts），timelineModel 三个模型构建器与 getTaskInterval 去 dateField 参数改为链内解析，拖拽写入目标 = 锚定字段 ?? ganttEndField，generateVirtualInstances 第 4 参改可选（任务视图仍传 taskViewTimeFieldFilter，甘特仍传 ganttStartField），TaskCard 重复任务完成写入走链；设置项/常量/i18n 键移除；tsc + 437 Jest 用例（新增回退链 6 例）+ build 全部通过

### 2026-10-16
- [x] T15.1 飞书同步日期+时间精度适配修复：完成 is_all_day 透传、双向精度检测、日期/完成时间归一化、哈希与合并适配；通过 tsc、431 个 Jest 测试和 npm run build

### 2026-10-15
- [x] T1 TypeScript 5.x + 全量 strict：升级 TypeScript，收紧 tsconfig/test 配置，删除 deprecated 转发层 `src/tasks/taskParser.ts`
- [x] T2 删除确认 + deleteTask 加固：确认交互、文件锁保护和删除后按原始行索引可靠恢复
- [x] T3 首扫批量事件：避免逐任务定时器刷新，首扫完成后统一发布批量事件
- [x] T4 状态栏统计防抖：合并高频刷新，通过值比对减少无效更新
- [x] T5 任务操作撤销：属性变更与删除任务支持 Notice 撤销按钮，采用单槽撤销策略

### 2026-10-13
- [x] `.gitattributes` 统一 LF，根治 CRLF 幻影修改（1210f51）
- [x] P1 性能：首扫完成后不再整视图重挂（300a5c1）
- [x] P0 性能：启动 Load layout ~10s 卡顿根治，骨架屏 + 异步首扫（11e458b）
- [x] 移动端导航 Dock + 桌面窄窗口日视图适配（d638089）
- [x] README 双语更新：秒开启动 / 导航 Dock / 窄窗口适配（本次会话）
- [x] 创建 AGENTS.md 会话协议：会话开始/结束必须读取 TODO.md
- [x] 创建本 TODO.md 追踪体系

### 2026-10-12 及更早
- [x] 1.6.2 发布，官方审查通过（9b437de）
- [x] 设置页 1.11/1.12 兼容层移除，minAppVersion → 1.13.0（a061309）
- [x] 任务弹窗打开卡顿三轮修复（5ea4dde）

---

## 📋 待办 — 全面改进计划（17 个有效任务，T12 已取消；详见 docs/plans/2026-10-12-full-improvement.md）

### Phase A — 基础设施与安全网
- [x] T1 TypeScript 5.x + 全量 strict
- [x] T2 删除确认 + deleteTask 加固
- [x] T3 首扫批量事件
- [x] T4 状态栏统计防抖 + 值比对
- [x] T5 任务操作撤销

### Phase B — 渲染性能
- [ ] T6 settingsVersion 退场：设置进 store
- [ ] T7 列表虚拟化 + 日期范围索引（react-virtuoso + 日期桶索引）

### Phase C — 视觉增强
- [ ] T8 CSS token 落地清扫（硬编码色 169 → <20）
- [ ] T9 优先级图标化（emoji → Lucide 单一映射源）
- [ ] T10 Modal focus trap

### Phase D — 交互增强
- [ ] T11 快捷键体系
- [ ] T13 自然语言日期轻解析
- [ ] T14 拖拽边缘自动滚动

### Phase E — 架构治理与交付
- [ ] T15 同步系统特征测试 + 口径 bug 修复
- [ ] T16 同步架构收敛：老引擎迁移至新框架
- [ ] T17 GitHub Actions CI
- [ ] T18 首次安装引导（空库示例卡）

### Phase F — 全量审查新发现（2026-12-13，详见 `docs/report-full-review-2026-12-13.md` §8）
- [x] T19 P0 缓存键分叉（2026-12-13）：`TaskRepository.storeTask()` 写入时把键迁移到任务自身规范 ID 并同步 fileIndex；新增 `tests/taskRepositoryKeyMigration.test.ts`（红：同一任务 2 份 → 绿：1 份，且整文件删除不留幽灵）
- [ ] T20 P0 排序提速：Collator 已完成（2026-12-13，2000 条描述排序 88.87ms → 2.79ms，bench 断言 ≤8ms）；**剩余**：合并 Week/Month/Day 三视图各自的两次 `sortTasks`
- [x] T21a P0 `TaskCard` memo 击穿（2026-12-13）：`hideTooltip` 改 `useCallback` 并传给周视图时间块/全天条；**剩余** T21b：拖拽落点状态移出 React state（改 ref + 直改样式）
- [x] T22 P0 甘特增量 O(N²)（2026-12-13）：渲染时登记 `rowElements` / `barElements` / `rowIndexById` 三个索引，增量更新改为查表，删掉逐任务 `querySelector` 与 `tasks.findIndex`；任务列表增量只更新 modified，不再遍历全集
  - 实测（jsdom，单条任务改动）：全文档查询 **308/908/1808 次（3N+8）→ 恒定 8 次**；耗时 300 行 876ms → **3.1ms**、600 行 4043ms → **4.9ms**、2000 行 20.7ms（此前无法在 jsdom 里跑完）
  - 守卫：`tests/ganttRenderer.render.test.ts` 第 5 例断言「代价与任务总数无关」；另补删任务、增任务两例（索引不留残项）
- [x] T23 P0 解析/写回状态符号对齐（2026-12-13）：解析大小写不敏感（`[X]`→done）、未知符号经 `checkboxSymbol` 原样写回、显式改状态时清除原始符号；新增 `tests/checkboxSymbolRoundTrip.test.ts`（红 3 项 → 绿 4 项）；**剩余**：把 `settings.taskStatuses` 传入解析链，让自定义符号映射到自定义状态 key（当前只保证不被抹平）
- [ ] T24 P0 同步：`syncDirection` 生效 + 状态文件原子写 + 删除墓碑
- [x] T30 i18n 缺键（2026-12-13）：补 `common.open`（中英），新增 `tests/i18nKeyIntegrity.test.ts` 守卫「源码字面量键 ⊆ 两个 locale」（当前 652 个键全绿）

### Phase G — 已拍板的改动（2026-12-13 用户确认）
- [x] 决策：`[X]` 统一归一成小写 `[x]` 写回（用户确认保留归一，不再逐字保留大写；`tests/checkboxSymbolRoundTrip.test.ts` 锁定该行为，后续不要"修回去"）
- [x] T31a 稳定身份落地（2026-12-13，用户批准方案 A）：新增 `src/data-layer/taskIdentity.ts`（指纹 + 匹配：行号&指纹 → 指纹 → 位移校正后的行号），解析时把上一代 `stableId` 沿用到新一代任务；`taskKey` 与甘特 ID 优先用 `stableId`；删除占位改用上一代任务对象（带 stableId）。**不改缓存键/同步状态**——那是 `filePath:lineNumber` 的协议键（飞书 `obsidianTaskId` 依赖它），ID 掺哈希会让每次编辑都换身份、并冲掉现有同步状态。测试：`tests/taskIdentity.test.ts` 6 例（插行/就地改/插行+改/删除/同内容多条）
- [x] T31b 甘特行按身份复用（2026-12-13）：结构重绘时按任务 ID 快照旧行/旧条，同 ID 直接搬回并只改坐标（新增 `positionRowGroup` / `refreshRowContent`），监听器与 foreignObject 内 HTML 原样保留；`GanttView` 不再因行序变化销毁重建，改由渲染器内部升级
  - 实测（jsdom，中间插一条 vs 全量重绘）：300 行 76.3 / 92.4ms；600 行 122.7 / 216.6ms；1200 行 239.4 / 364.4ms
  - 守卫：`tests/ganttRenderer.render.test.ts` 断言插行后 s-t5 的行/条是**同一个 DOM 节点**，且 y 恰好平移一行（40px）
- [x] T31c 甘特网格改 CSS 底纹 + 单条高亮带（2026-12-13，方案 A）：
  - `gridRenderer` 只画垂直时间线；斑马纹与行分隔线改由 svg 的 `background-image`（两条 `repeating-linear-gradient`，行高经 `--gc-gantt-row-h` 传入）；删掉逐行 rect/line 与不透明底色矩形
  - 行悬停高亮从一个「每行一个 rect 改 fill」变成每个区域一条可移动矩形（`createRowHighlightBand`）
  - 实测一次插入（600 行）：分配元素 **1310 → 71**，且与行数无关；耗时 123.9 → 101.5ms（剩余成本是整棵树重挂与逐条改坐标，不是创建）
  - 视觉核对：用真实渲染器 + 真实 CSS 在 Chrome 里出图（preview 见 `docs/` 说明），斑马纹、0.5px 行分隔线、跨双栏悬停高亮均正常
- [x] T31d 身份改造验收（2026-12-13）：新增 `tests/incrementalMatchesRescan.prop.test.ts`——4 个固定种子 × 24 步随机编辑（插行/删行/改内容/换序），**每一步**都比对「增量维护的仓库」与「全新数据源重扫」的任务集；顺带把 diff 的二次匹配从 O(k²) filter/findIndex 改成 Map 索引 O(k)，并删掉 500 条静默上限
- [ ] 方案 B（显式 GUID 写回文件）已否决于 2026-12-13：会改写用户笔记、回滚成本高，且 A 已覆盖实际痛点
- [x] T32 甘特渲染装置（2026-12-13）：`tests/harness/{obsidianDom,ganttHarness}.ts` 在 jsdom 里挂载 `svgGanttRenderer`，可统计节点/行/条/监听器/全文档查询/渲染耗时；`tests/ganttRenderer.render.test.ts` 5 例锁定行为。实测（jsdom，非浏览器）：节点 ≈18.6/任务、监听器 ≈9/任务（2000 行推算 ≈3.7 万节点 / ≈1.8 万监听器），全量渲染 300 行 103ms；**单条任务改动的增量更新做 3N 次全文档查询**，300 行 876ms、600 行 4043ms（jsdom 绝对值为上界，倍率是真实信号）
- [ ] T33 P1 甘特真正增量插入：把行/条创建抽成节点工厂，插入时 `insertBefore` 只挂新节点、只重排下方行（不清空整棵 SVG）；补渲染层性质测试「增量 DOM == 全量重建」。证据与验收见 `docs/plans/2026-12-13-gantt-incremental-insertion-spec.md` 与 `docs/issues/L-012` → L-012
- [ ] T25 P1 可达性三件套：roving tabindex（年/月）、任务卡可聚焦、Modal 换原生 `<dialog>`
- [ ] T26 P1 对比度整改：标签药丸改墨色档、甘特条改双编码（WCAG 实测 1.79–3.50）
- [ ] T27 P1 图标收口：`PRIORITY_ICONS` → Lucide 映射，卡片/菜单/甘特共用
- [ ] T28 P1 `<MotionConfig reducedMotion="user">` + 去掉 `AnimatePresence mode="wait"`
- [ ] T29 P1 减法版 T8：先删 26 个零引用 token 与约 250 行死 CSS（`toolbar.css` 的 view-toggle/date-mode/today 等），再按原值替换间距/字号

---

## 🚫 已取消 / 不做

### T12 月格双击快速创建

- 2026-10-15：用户确认不需要，已从待办计划移除，不进入实施。

## 🔭 远期路线图（v2.0.0，来自 README Roadmap）
- [ ] 第三方日历订阅（飞书日历、Outlook 日历）
- [ ] Microsoft To Do 同步
- [ ] 通过 CalDAV 接入 Google / Apple 日历

---

## 💡 新需求（会话中提出，待排期）

### 任务父子关系 + 甘特聚合（2026-11-27 已实施，分支 dev/task-hierarchy，方案见 docs/plans/2026-11-27-task-hierarchy.md）
- [x] 需求分析与方案定稿（2026-11-27）：13 项设计决策经用户确认（子任务写 `%%[parent:: tid]%%`、tid 懒写入、children 运行时反查；单父/跨文件/拒环；进度=已完成叶子/叶子总数；甘特分组可折叠；显式日期优先；仅做数据层↔UI 契约）

### GitHub Issue #43 标签等优化（2026-11-17 分析，https://github.com/sustcsugar/obsidian-gantt-calendar/issues/43）
- [x] 诉求 1·标签隐藏选项（2026-11-18 完成）：补齐任务视图四开关 taskViewShowCheckbox/Tags/Priority/Ticktick，设置 → 视图 → 任务卡片显示控制新增任务视图行，UI 与其他视图一致，默认值与原 preset 一致（commit 089b0f6）
- [ ] 诉求 2·标签放在任务之后：TaskCard 渲染顺序已是 description→tags（TaskCard.tsx:429→437），与 #35 子诉求"标签后置"同源，预计解析层已支持，合并做端到端验证后统一回复
- [ ] 诉求 3·编辑任务自动填充计划(scheduled)日期：TaskFormModal 编辑模式 scheduledDate 为空时不回填（TaskFormModal.tsx:138），用户期望与开始日期一致时自动填充；需确认交互（自动复制 startDate 或仅默认值）

### 移动端触屏创建手势真机验证（2026-11-13 提出）
- [ ] 在 Obsidian 移动端侧栏 / 日视图 / 周视图实测：上下滑动时间线顺畅无蓝色预览闪烁、长按后拖动可创建自定义区间、长按不拖动创建默认 1 小时区间；确认长按 500ms 与抖动阈值 12px 的手感是否合适

### GitHub Issue #35 审查结论（2026-10-27，https://github.com/sustcsugar/obsidian-gantt-calendar/issues/35）
> 设计澄清（用户 2026-10-27）：任务视图定位是独立全功能筛选面板（自带 taskViewTimeFieldFilter，不跟 dateFilterField 联动是有意为之）；日/周/月/年时间线重设计后跨度任务由 ganttStartField/ganttEndField 驱动。#35 的「任务视图不跟设置走」部分属设计如此，非 bug，回复 issue 解释设计即可。
- [x] dateFilterField 设置退场：单日期任务改为内置回退链锚定（due→scheduled→start，resolveAnchorDateField），替代原 4 个残留角色（单日期可见性/锚定、时间线拖拽写入目标、重复任务展开字段、TaskCard 重复完成写入）；设置项与 i18n 键已移除，旧 data.json 残留键无害
- [x] 子诉求·分视图打开命令（2026-11-17 完成）：移除 open-calendar-view，改为 open-day/week/month/year/gantt-view 五条分视图命令 + open-task-view（src/commands/common.ts 重构为映射表循环注册），i18n 键同步更新；tsc + build + 441 Jest 用例全过
- [ ] 子诉求·排序「保持原样」：SORT_OPTIONS（src/tasks/taskSorter.ts:12）无 original 项，需新增保序选项
- [ ] 子诉求·标签后置显示：extractTags 按全文匹配位置无关，预计解析层已支持，待端到端验证后回复用户
