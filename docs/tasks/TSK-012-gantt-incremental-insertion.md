# TSK-012 甘特增量插入与身份一致性收口

Status: ready-for-agent
Priority: P1
Area: 甘特
Aliases: T33

2026-12-15 更新。[视口重构](../archive/report-gantt-engine-2026-12-15.md)已复用可见行并按身份更新，以下为历史基线。仍需按可见窗口和缓冲区复验随机编辑等价性，包含插入时的滚动位置与拖拽中断。
Verification: needs-regression
Related: TSK-005, TSK-006, TSK-069, TSK-071

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · needs-regression

- 原判断 · 中间插入可能重建全表并破坏交互。
- 观察与依据 · ganttRenderer.render.test.ts 的单行增删、节点复用和改挂重排通过。calendarHierarchy.test.ts 的 G14 比对了固定改挂序列。仓库性质测试没有覆盖随机 DOM 编辑。
- 下一步 · 给 200 行生成固定种子的 50 次插删和改挂，每步对照全量重建，再检查拖动中断、悬停与滚动锚点。
- 去重 · 与 TSK-005, TSK-006, TSK-069, TSK-071 相关，验收目标独立。

## 历史问题

在中间插入一行时，甘特仍清空整棵 SVG 树并重排全部行；渲染层没有测试能证明"增量渲染结果 == 全量重建"（仓库层已有 T31d 的性质测试）。

## 历史证据

- spec：[docs/plans/2026-12-13-gantt-incremental-insertion-spec.md](../plans/2026-12-13-gantt-incremental-insertion-spec.md)
- 现状实测（jsdom，相对比较）：增量更新约 3N 次全文档查询，300 行 876ms / 600 行 4043ms；全量渲染 300 行 103ms；每任务约 18.6 节点、9 监听器
- 数据层 diff 已由 T31d 收敛（Map 配对、无 500 上限），不在本条范围
- 旧编号 T33（增量插入，见规格）

## 验收

- 单条插入：全文档查询 = 0；新建节点 ≈ 一行一条；移动节点数 = 插入位置以下行数
- 性质测试：200 行 × 50 次随机编辑后，增量 DOM 与全量重建逐项一致
- 渲染层性质测试：增量 DOM 与全量重建逐项一致（仓库层已由 T31d 覆盖）
- 插入后滚动位置、悬停高亮、进行中的拖拽均正确

## 关联

- TSK-006（窗口化已完成）
- TSK-005（行号漂移事件风暴，身份改造的上游动机）
- 前置已完成：T31a 稳定身份、T31b 按 ID 复用节点、T31c 网格 CSS 底纹、T31d 身份验收、T32 jsdom 渲染装置

## 迁移来源 · 2026-12-15

> **163** T33 P1 甘特真正增量插入：把行/条创建抽成节点工厂，插入时 `insertBefore` 只挂新节点、只重排下方行（不清空整棵 SVG）；补渲染层性质测试「增量 DOM == 全量重建」。证据与验收见 `docs/plans/2026-12-13-gantt-incremental-insertion-spec.md` 与 `docs/tasks/TSK-012` → TSK-012
>
> **I22** \| TSK-012 \| [甘特增量插入与身份一致性收口](TSK-012-gantt-incremental-insertion.md) \| ready-for-agent \| P1 \| 甘特 \| TSK-006（窗口化已完成）, TSK-005（行号漂移事件风暴，身份改造的上游动机）, 前置已完成：T31a 稳定身份、T31b 按 ID 复用节点、T32 jsdom 渲染装置 \|

## 进展

- 2026-12-15 · ready-for-agent → ready-for-agent · 补连续插入、删除、改挂、拖动中断与滚动锚点等价性。按监听器预算评估事件委托收益。
