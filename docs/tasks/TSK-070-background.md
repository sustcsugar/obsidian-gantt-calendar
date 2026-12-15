# TSK-070 网格底纹与悬停带

Status: done
Priority: unknown
Area: 甘特
Aliases: T31c
Closed: 2026-12-13

## 迁移来源 · 2026-12-15

后续宽屏修正见 TSK-021。

> **155** T31c 甘特网格改 CSS 底纹 + 单条高亮带（2026-12-13，方案 A）：
>
> **156** - `gridRenderer` 只画垂直时间线；斑马纹与行分隔线改由 svg 的 `background-image`（两条 `repeating-linear-gradient`，行高经 `--gc-gantt-row-h` 传入）；删掉逐行 rect/line 与不透明底色矩形
>
> **157** - 行悬停高亮从一个「每行一个 rect 改 fill」变成每个区域一条可移动矩形（`createRowHighlightBand`）
>
> **158** - 实测一次插入（600 行）：分配元素 **1310 → 71**，且与行数无关；耗时 123.9 → 101.5ms（剩余成本是整棵树重挂与逐条改坐标，不是创建）
>
> **159** - 视觉核对：用真实渲染器 + 真实 CSS 在 Chrome 里出图（preview 见 `docs/` 说明），斑马纹、0.5px 行分隔线、跨双栏悬停高亮均正常
