# TSK-021 修复宽屏横线缺失

Status: done
Priority: unknown
Area: 甘特
Closed: 2026-12-15

## 迁移来源 · 2026-12-15

> **40** 修复[甘特宽屏横线局部消失](../assets/gantt-hierarchy/wide-row-lines.png)。两栏共享行高，1 px 分隔线随底纹平铺，短排期铺满视口。Chrome 合成宽屏、明暗、滚动与多倍率检查通过，Jest 58 套件 665 例、生产构建及 30 万行基准通过。ESLint 0 错误、5 条已有警告。
