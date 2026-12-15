# TSK-055 拖动边缘自动滚动

Status: open
Priority: unknown
Area: 交互
Aliases: T14
Verification: unverified
Related: TSK-007, TSK-085, TSK-112

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · unverified

- 原判断 · 边缘拖动需要自动滚动。
- 观察与依据 · WeekTimelineGrid.tsx 拖动时更新预览，甘特另有 taskDragController.ts。缺少目标视图、热区和速度约定。
- 下一步 · 分别确认时间线和甘特的滚动容器、轴向及停止条件，验证边缘停留、移出与取消时不误写日期。
- 去重 · 与 TSK-007, TSK-085, TSK-112 相关，验收目标独立。

[原改进计划](../plans/2026-10-12-full-improvement.md)

## 迁移来源 · 2026-12-15

> **122** T14 拖拽边缘自动滚动
