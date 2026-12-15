# TSK-052 限制模态框焦点

Status: open
Priority: unknown
Area: 交互
Aliases: T10
Verification: needs-regression
Related: TSK-074

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · needs-regression

- 原判断 · 模态框内应限制键盘焦点。
- 观察与依据 · Modal.tsx 打开时聚焦面板并处理 Escape，未见 Tab 循环。jsdom 的表单保存测试不模拟浏览器默认焦点遍历。
- 下一步 · 在宿主从首末控件双向 Tab，嵌套父项选择器后逐层 Escape，检查焦点恢复。
- 去重 · 与 TSK-074 相关，验收目标独立。

[原改进计划](../plans/2026-10-12-full-improvement.md)

## 迁移来源 · 2026-12-15

> **117** T10 Modal focus trap
