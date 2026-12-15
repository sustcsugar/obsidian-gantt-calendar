# TSK-112 拖动时间条时预览目标日期

Status: needs-triage
Priority: unknown
Area: 甘特
Verification: unverified
Related: TSK-002, TSK-055, TSK-085

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · unverified

- 原判断 · 希望拖动时显示目标日期。
- 观察与依据 · taskDragController.ts 移动条体并监听 pointercancel。calendarHierarchy.test.ts 的 G07 与 TSK-002 已验放手后的写回，未规定移动中的日期提示格式。
- 下一步 · 确认条体双日期和端点单日期的展示位置，再检查触控中断、移出及取消后无提示残留和写入。
- 去重 · 与 TSK-002, TSK-055, TSK-085 相关，验收目标独立。

## 目标与来源

拖动时间条时预览目标日期

来源 · [report-full-review-2026-12-13 §6.6](../archive/report-full-review-2026-12-13.md)

## 验收

条体和左右端点显示对应日期，取消拖动后清理反馈且不写回。已有 pointercancel 监听，需复测触控中断。

## 进展

- 2026-12-15 登记。
