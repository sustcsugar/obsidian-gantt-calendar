# TSK-121 评估统一 React 与命令式悬浮运行时

Status: needs-triage
Priority: unknown
Area: 交互
Verification: unverified
Related: TSK-017, TSK-120

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · unverified

- 原判断 · React 和命令式悬浮可能需要合并。
- 观察与依据 · TooltipProvider.tsx 与 tooltipManager.ts 保持不同生命周期，已有共享内容、定位和互斥机制。tooltipSections.test.ts 只证明内容构建，跨窗释放未覆盖。
- 下一步 · 从卡片快速移到甘特条，切换视图并关闭弹出窗口，验证只显示一个悬浮且卸载无残留，再决定是否合并。
- 去重 · 与 TSK-017, TSK-120 相关，验收目标独立。

## 目标与来源

评估统一 React 与命令式悬浮运行时

来源 · [report-full-review-2026-12-13 §8 P3](../archive/report-full-review-2026-12-13.md)

## 验收

区分已共享的内容与两套显示生命周期。验证跨视图单例互斥、卸载清理与弹出窗口，再决定是否合并。

## 进展

- 2026-12-15 登记。
