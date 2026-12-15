# TSK-030 长按创建与滑动手势

Status: done
Priority: unknown
Area: 移动
Closed: 2026-11-13

## 迁移来源 · 2026-12-15

> **70** 移动端时间线触屏创建手势重做：按下不再立即显示蓝色预览、不再阻止滚动；长按 500ms 后才允许创建，长按后拖动为自定义区间、长按后不拖动为默认 1 小时区间，短按与普通滑动不创建任务；桌面鼠标路径（点击创建、拖拽选区、hover 预览）保持原样。新增共享模块 `src/ui/views/week/timelineTouchCreate.ts`（长按与抖动阈值、非被动 touchmove 滚动拦截、统一手势状态类型）；改造 `DayTimelineCanvas`（侧栏每日时间线 + 日视图）与 `WeekTimelineGrid` 的 DayColumn（周视图）；document 监听改用稳定包装函数统一解绑，避免 `touch-action: none` 残留导致画布无法滚动；两个画布补 user-select / touch-callout 禁用。新增 4 个 jsdom 回归用例；lint 0 error（4 个既有 warning）、tsc + build 通过、441 个 Jest 用例全过。
