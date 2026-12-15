# TSK-069 按身份复用甘特行

Status: done
Priority: unknown
Area: 甘特
Aliases: T31b
Closed: 2026-12-13

## 迁移来源 · 2026-12-15

> **152** T31b 甘特行按身份复用（2026-12-13）：结构重绘时按任务 ID 快照旧行/旧条，同 ID 直接搬回并只改坐标（新增 `positionRowGroup` / `refreshRowContent`），监听器与 foreignObject 内 HTML 原样保留；`GanttView` 不再因行序变化销毁重建，改由渲染器内部升级
>
> **153** - 实测（jsdom，中间插一条 vs 全量重绘）：300 行 76.3 / 92.4ms；600 行 122.7 / 216.6ms；1200 行 239.4 / 364.4ms
>
> **154** - 守卫：`tests/ganttRenderer.render.test.ts` 断言插行后 s-t5 的行/条是**同一个 DOM 节点**，且 y 恰好平移一行（40px）
