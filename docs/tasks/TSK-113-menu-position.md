# TSK-113 下拉菜单按实际尺寸避让视口边缘

Status: needs-triage
Priority: unknown
Area: 交互
Verification: needs-regression
Related: TSK-110, TSK-111

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · needs-regression

- 原判断 · 下拉菜单固定宽度估算可能导致越界。
- 观察与依据 · DropdownMenu.tsx 右对齐将锚点右端减 200，最小左距 8。未采集不同语言下的实际菜单宽高与裁切。
- 下一步 · 窄窗右下角打开长文本菜单，滚动后缩放，记录弹层边界与末项可点击性，再对照左对齐。
- 去重 · 与 TSK-110, TSK-111 相关，验收目标独立。

## 目标与来源

下拉菜单按实际尺寸避让视口边缘

来源 · [report-full-review-2026-12-13 §6.6](../archive/report-full-review-2026-12-13.md)

## 验收

复核 DropdownMenu 固定减 200 的定位。核对窄窗、底部、滚动与 resize 后菜单可达且跟随锚点。

## 进展

- 2026-12-15 登记。
