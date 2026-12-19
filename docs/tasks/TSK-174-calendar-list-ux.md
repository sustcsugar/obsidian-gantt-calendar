# TSK-174 实施月视图溢出、实时配色与层级列表规格

Status: partial
Priority: P1
Area: 视图
Verification: needs-regression
Depends-On: TSK-189

## 目标与来源

实施月视图溢出、实时配色与层级列表规格

来源 · 用户确认六轮设计决策 ADR-001 至 ADR-003

## 验收

完成 docs/plans/2026-12-19-calendar-list-spec.md 的行为、桌面、触屏及性能验收并记录证据

## 进展

- 2026-12-19 登记。

- 2026-12-19 · needs-triage → open · 复用总票负责最终交付。等待全部前置证据，尚未实施。

## [规格](../plans/2026-12-19-calendar-list-spec.md)交付矩阵

| 工单 | 条款 | 验收 | 直接前置 | 拆票时状态 |
|---|---|---|---|---|
| [175](TSK-175-month-cap.md) 按周连续排布跨日任务并准确显示隐藏数 | A1 A2 A3 | T01 T08 | - | ready-for-agent |
| [176](TSK-176-live-palette.md) 让两页侧栏与现有主视图实时响应状态配色 | B1 B2 | T03 | - | ready-for-agent |
| [177](TSK-177-tree-index.md) 跨文件聚合真实任务并验证甘特行为等价 | P1 C7 | T05 T08 | - | ready-for-agent |
| [178](TSK-178-mobile-days.md) 在移动月历选中日期查看完整跨日任务 | M1 | T07 | - | ready-for-agent |
| [179](TSK-179-perf-before.md) 建立可重复的列表与密集月份性能基线 | P4 | T08 | - | ready-for-agent |
| [180](TSK-180-month-panel.md) 从日期胶囊打开完整任务浮层并连续操作 | A3 A4 A5 S2 | T02 | 175 | open |
| [181](TSK-181-panel-drop.md) 从溢出浮层拖出任务安全改期 | A6 | T02 | 180 | open |
| [182](TSK-182-tree-lists.md) 在任务视图和侧栏切换树形列表并独立折叠 | C1 C2 C3 C4 C7 S1 P3 | T04 T05 T08 | 177 | open |
| [183](TSK-183-tree-filter.md) 筛选后保留必要祖先与完整分支进度 | C5 | T05 | 182 | open |
| [184](TSK-184-tree-search.md) 搜索命中路径临时展开并还原浏览位置 | C6 S2 | T05 T04 | 183 | open |
| [185](TSK-185-tree-preview.md) 将周期预览附在源任务下并保留全局排序 | C4 C8 | T06 | 182 | open |
| [186](TSK-186-mobile-tree.md) 在移动任务库提供触控树形操作 | M2 C1 C2 C3 C5 C6 C7 S1 S2 P3 | T07 T05 | 184 | open |
| [187](TSK-187-list-window.md) 按可见行数窗口化列表及长浮层 | P2 P3 | T08 T05 T02 | 180 182 | open |
| [188](TSK-188-ux-integration.md) 验证跨端配色、窗口化与任务操作组合 | B1 B2 P1 P2 P3 S1 S2 | T02 T03 T04 T05 T06 T07 | 176 181 185 186 187 | open |
| [189](TSK-189-perf-after.md) 复测大规模任务并校准渲染阈值 | P1 P2 P3 P4 | T08 | 179 188 178 | open |

建议先固定 179 基线快照。175 与 180 共用月视图，176 与 182 共用设置保存，184、185、187 共用列表入口，合并时协调写入。现况以各票详情为准。008、092、145、155、168 分别提供月模型性能、隐藏页、移动端、身份与写回背景，不代替本规格验收。

总票在 189 通过后核对 T01–T08 和所有前置证据，补齐中英文 README 与开发指引，运行 npm run verify，分别记录桌面、触屏及性能结果。缺证据或回归未解决时不归档。

- 2026-12-19 · open → partial · 总票已集成 A1–P4，双语 README 和开发导航已更新。基线 45dadf18 加工作区快照，详见 179、189。独立 Obsidian 合成库验证树形折叠与月浮层。待真实触屏、桌面完整拖放和重启矩阵，暂不归档。

- 2026-12-19 · partial → partial · 自动化记录见各票和 artifacts/verify.json。独立桌面合成库折叠、40 项浮层、Esc 及调色落盘通过。当前无可用 iOS 实机，触屏验收未完成。

- 2026-12-19 · partial → partial · 2026-12-19 · 代码审查（基线 45dadf18 + 工作区快照 /tmp/gc174.pXH4Y8/base，仅 TSK-174 写入范围）。已复现并登记：TSK-190 重复父 tid 子任务归属随顺序变化且无告警（C7）；TSK-191 侧栏切换语言标签不刷新（TSK-176 改为 bumpSettings 的回归）；TSK-192 窄主面板 +N 胶囊被裁切（A3，Chrome 实测 520px 起裁切、320px 不可见）；TSK-193 上下文根排序与搜索隐藏数偏差（C4–C6）。Chrome 合成月视图核对：横条与格内卡片同行对齐、容量与隐藏数一致、跨周独立，+N 胶囊位于日期头右侧。自动化：calendarHierarchy/listProjection/ui174/mobileWorkspace/mobileV3 59 项通过；test:visual、bench:browser、bench:gantt、check:tools、check:verify、lint、check:rules 通过。npm run verify 当前在 build 失败，原因是 TSK-167 的 tests/eventBus.test.ts 类型错误（TS2322，非本票范围）；npm test 另有 feishuSync TSK-057 时间戳断言失败与 dataSourceLifecycle 偶发超时，均非本票改动。剩余证据：真实触屏（T07）、桌面四角与弹窗联动、完整拖放、重启矩阵、多主题配色，仍按 175–189 各票记录。
