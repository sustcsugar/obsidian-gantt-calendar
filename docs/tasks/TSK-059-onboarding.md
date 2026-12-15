# TSK-059 空库首次安装引导

Status: open
Priority: unknown
Area: 引导
Aliases: T18
Verification: unverified
Related: TSK-048

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · unverified

- 原判断 · 首次空库需要示例卡。
- 观察与依据 · TaskView.tsx 有 noTasks 与 loadError 提示。空库、筛选后无结果和未完成首扫是否展示示例尚无约定。
- 下一步 · 明确首次判定、关闭记忆和示例是否写盘，在空库、全被过滤和加载失败三种情况下分别检查。
- 去重 · 与 TSK-048 相关，验收目标独立。

[原改进计划](../plans/2026-10-12-full-improvement.md)

## 迁移来源 · 2026-12-15

> **128** T18 首次安装引导（空库示例卡）
