# TSK-111 复核窄窗滚轮翻月与纵向滚动冲突

Status: needs-triage
Priority: unknown
Area: 交互
Verification: needs-regression
Related: TSK-055, TSK-113

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · needs-regression

- 原判断 · 窄窗滚轮翻月可能阻止向下滚动。
- 观察与依据 · MonthView.tsx 注册非被动 wheel 并调用 preventDefault。没有可滚动六周网格与真实触控板的组合结果。
- 下一步 · 缩窄宿主直至出现滚动条，用滚轮和触控板到达最末周，再复测宽窗翻月与边界方向。
- 去重 · 与 TSK-055, TSK-113 相关，验收目标独立。

## 目标与来源

复核窄窗滚轮翻月与纵向滚动冲突

来源 · [report-full-review-2026-12-13 §6.6](../archive/report-full-review-2026-12-13.md)

## 验收

在可滚动的六周月份检查底部可达，验证触控板、鼠标和正常宽度下的翻月。

## 进展

- 2026-12-15 登记。
