# TSK-084 #43 确认计划日回填方式

Status: needs-info
Priority: unknown
Area: 交互
Verification: unverified
Related: TSK-083

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · unverified

- 原判断 · #43 希望编辑时自动补计划日。
- 观察与依据 · TaskFormModal.tsx 编辑时 scheduledDate 取现值或 null。缺少开始日变化和用户主动清空时的回填约定。
- 下一步 · 确认只显示建议值还是保存时写入，覆盖已有计划日、无开始日、明确清空和取消编辑。
- 去重 · 与 TSK-083 相关，验收目标独立。

## 迁移来源 · 2026-12-15

> **200** GitHub Issue #43 标签等优化（2026-11-17 分析，https://github.com/sustcsugar/obsidian-gantt-calendar/issues/43）
>
> **203** 诉求 3·编辑任务自动填充计划(scheduled)日期：TaskFormModal 编辑模式 scheduledDate 为空时不回填（TaskFormModal.tsx:138），用户期望与开始日期一致时自动填充；需确认交互（自动复制 startDate 或仅默认值）
