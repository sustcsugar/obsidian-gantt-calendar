# TSK-083 #43 与 #35 验证标签后置

Status: open
Priority: unknown
Area: 视图
Verification: needs-regression
Related: TSK-082, TSK-105, TSK-114

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · needs-regression

- 原判断 · #43 和 #35 共同要求标签显示在标题后。
- 观察与依据 · TaskCard.tsx 中 description 位于 tags 前。TSK-002 的拖动试验另发现写回会移动标签，无法据此判断不同卡片预设的显示顺序。
- 下一步 · 用同一标题的前置、后置及层级标签，在开启显示的日、周、月和任务列表核对 DOM 顺序与重开结果。两条反馈共用本项。
- 去重 · #43 与 #35 的标签后置合并在本项。显示开关、写回顺序及解析边界分别见 TSK-082, TSK-105, TSK-114。

## 迁移来源 · 2026-12-15

> **200** GitHub Issue #43 标签等优化（2026-11-17 分析，https://github.com/sustcsugar/obsidian-gantt-calendar/issues/43）
>
> **202** 诉求 2·标签放在任务之后：TaskCard 渲染顺序已是 description→tags（TaskCard.tsx:429→437），与 #35 子诉求"标签后置"同源，预计解析层已支持，合并做端到端验证后统一回复
>
> **208** GitHub Issue #35 审查结论（2026-10-27，https://github.com/sustcsugar/obsidian-gantt-calendar/issues/35）
>
> **213** 子诉求·标签后置显示：extractTags 按全文匹配位置无关，预计解析层已支持，待端到端验证后回复用户
