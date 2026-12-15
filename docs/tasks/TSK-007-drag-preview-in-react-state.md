# TSK-007 量测周视图拖动预览的实际重绘次数

Status: open
Priority: P1
Area: 视图
Aliases: T21b
Verification: needs-regression
Related: TSK-062, TSK-055

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · needs-regression

- 原判断 · 周视图跨吸附点会重绘整格。
- 观察与依据 · WeekTimelineGrid.tsx 仍持有 dropLine、dropPreview、dragOverCol 和 alldayDragDay，部分 setter 在值相同时返回原值。稳定卡片回调后缺少 Profiler 记录，不能沿用旧提交次数。
- 下一步 · 以 7 列、15 分钟吸附拖动两小时，再跨三天，记录提交次数与各列更新，和 TSK-062 回调优化分开核算。
- 去重 · 与 TSK-062, TSK-055 相关，验收目标独立。

## 历史问题

周视图把落点线、预览块、悬停列、全天落点四个值放在顶层 state，`dragover` 每跨一个 15 分钟吸附点就更新一次，导致 7 个未 memo 的 DayColumn 与全部时间块 reconcile。同文件已有的 `showGhost` 是"ref + 直改样式"的正确范式。

## 历史证据

- `WeekTimelineGrid.tsx:143-148` 四个 state；`:810-831` 每 `dragover` 更新。
- 推算：单步约 800 个元素，拖 2 小时约 8 步。

## 验收

- 拖动 3 天全程用 Profiler 包 `WeekTimelineGrid`：commit 次数 ≤ 1（当前约 8）；或给 DayColumn 加自增计数，拖动期间为 0。

## 关联

- 旧编号 T21b

## 迁移来源 · 2026-12-15

T21a 已稳定回调。本项单独验收拖拽预览的提交次数。

> **133** T21a P0 `TaskCard` memo 击穿（2026-12-13）：`hideTooltip` 改 `useCallback` 并传给周视图时间块/全天条；**剩余** T21b：拖拽落点状态移出 React state（改 ref + 直改样式）
>
> **I17** \| TSK-007 \| [拖拽落点预览放在 React state，每跨一个吸附点整网格重渲](TSK-007-drag-preview-in-react-state.md) \| open \| P1 \| 视图 \| TODO T21b \|
