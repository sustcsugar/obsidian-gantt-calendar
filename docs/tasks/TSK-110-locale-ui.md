# TSK-110 清理组件中的硬编码界面文案

Status: needs-triage
Priority: unknown
Area: 文案
Verification: needs-regression
Related: TSK-067, TSK-113

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · needs-regression

- 原判断 · 切换语言后可能残留硬编码中文。
- 观察与依据 · DropdownMenu.tsx 的空态直接渲染“无选项”。i18nKeyIntegrity.test.ts 通过只能说明键完整，未在双语环境实际打开空菜单。
- 下一步 · 分别用中英文显示空菜单、关闭按钮和错误通知，检查可见文案与无障碍名称。
- 去重 · 与 TSK-067, TSK-113 相关，验收目标独立。

## 目标与来源

清理组件中的硬编码界面文案

来源 · [report-full-review-2026-12-13 §6.8](../archive/report-full-review-2026-12-13.md)

## 验收

覆盖 DropdownMenu 空态“无选项”、关闭按钮和错误提示。分别切换中英文验证，避免仅检查字面键存在性。

## 进展

- 2026-12-15 登记。
