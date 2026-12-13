# L-007 拖拽落点预览放在 React state，每跨一个吸附点整网格重渲

Status: open
Priority: P1
Area: 视图

## 问题

周视图把落点线、预览块、悬停列、全天落点四个值放在顶层 state，`dragover` 每跨一个 15 分钟吸附点就更新一次，导致 7 个未 memo 的 DayColumn 与全部时间块 reconcile。同文件已有的 `showGhost` 是"ref + 直改样式"的正确范式。

## 证据

- `WeekTimelineGrid.tsx:143-148` 四个 state；`:810-831` 每 `dragover` 更新。
- 推算：单步约 800 个元素，拖 2 小时约 8 步。

## 验收

- 拖动 3 天全程用 Profiler 包 `WeekTimelineGrid`：commit 次数 ≤ 1（当前约 8）；或给 DayColumn 加自增计数，拖动期间为 0。

## 关联

- TODO T21b
