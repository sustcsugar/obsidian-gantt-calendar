# TSK-114 核实链接片段与标签边界误判

Status: needs-triage
Priority: unknown
Area: 解析
Verification: needs-regression
Related: TSK-083, TSK-103

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · needs-regression

- 原判断 · 链接片段可能被当成标签。
- 观察与依据 · taskParser/utils.ts 使用 RegularExpressions.ts 的 matchTags，要求首字符为英文或汉字，后续可含斜线，未要求井号前有空白。尚未确定网址与中文相邻文本的预期。
- 下一步 · 将 URL 片段、连字符、数字开头、层级及中文相邻分别送入单行和批量解析，对照确认后的标签与标题。
- 去重 · 与 TSK-083, TSK-103 相关，验收目标独立。

## 目标与来源

核实链接片段与标签边界误判

来源 · [report-full-review-2026-12-13 §3.7](../archive/report-full-review-2026-12-13.md)

## 验收

覆盖 URL 锚点、连字符、数字开头、层级标签与中英文相邻文本，区分期望语法与解析缺陷。

## 进展

- 2026-12-15 登记。
