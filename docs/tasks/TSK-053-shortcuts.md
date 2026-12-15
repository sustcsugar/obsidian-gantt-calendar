# TSK-053 快捷键体系

Status: open
Priority: unknown
Area: 交互
Aliases: T11
Verification: unverified
Related: TSK-074, TSK-086

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · unverified

- 原判断 · 需统一快捷键。
- 观察与依据 · common.ts 注册分视图和侧栏命令，尚无全局与局部快捷键冲突策略。TSK-086 已覆盖命令入口。
- 下一步 · 确认默认绑定、用户重映射与编辑器输入时的作用域，再验证与宿主同键冲突。
- 去重 · 与 TSK-074, TSK-086 相关，验收目标独立。

[原改进计划](../plans/2026-10-12-full-improvement.md)

## 迁移来源 · 2026-12-15

> **120** T11 快捷键体系
