# 文档导航

## 了解产品与研发约定

| 我想了解 | 维护入口 |
|---|---|
| 使用方法、已支持功能与路线图 | [中文](../README_zh.md) · [English](../README.md) |
| 随想、任务写法、项目笔记和手机操作 | [进阶指南](README-advanced_zh.md) · [Field guide](README-advanced.md) |
| 开始一次变更、保护笔记和确认操作边界 | [项目协作指引](../AGENTS.md) |
| 从症状定位代码、理解视图和数据流 | [开发导航](agents/development.md) |
| 核对领域术语和决策依据 | [领域文档约定](agents/domain.md) · [设计决策](adr/ADR-index.md) |
| 验证改动、查看证据或进行设备验收 | [验收清单](agents/validation.md) |

## 查任务和实施规格

- [当前任务](../TODO.md)按工作阶段列出摘要。[已关闭任务](tasks/README.md)按月份归档。两处均链接到任务详情，最新观察、证据与剩余步骤只写在详情中。
- 知道编号时可直接运行 `npm run tasks -- show TSK-125`。分诊、查询与并发更新见[任务流程](agents/task-tracker.md)和[分诊标签](agents/triage-labels.md)。
- 实施规格记录设计和验收条件。判断是否仍需实施时，先核对关联任务的验证结论。

| 工作 | 实施规格 | 最新进展 |
|---|---|---|
| 桌面日视图执行工作台 | [R07 行为与验收](plans/2026-12-25-desktop-day-execution-spec.md) | [TSK-215](tasks/TSK-215-workspace-views.md) |
| 月视图、实时配色与层级列表 | [行为与验收](plans/2026-12-19-calendar-list-spec.md) | [TSK-174](tasks/TSK-174-calendar-list-ux.md) |
| 移动端日程、侧栏、任务库和表单 | [V3 设计与验收](plans/2026-12-19-mobile-v3-spec.md) | [入口](tasks/TSK-145-mobile-shell.md) · [日程](tasks/TSK-146-mobile-agenda.md) · [任务库](tasks/TSK-147-mobile-library.md) · [表单](tasks/TSK-148-mobile-form.md) · [移动端组件巡检](tasks/TSK-205-mobile-ui-consistency.md) |
| 手机端紧凑任务行、标题栏入口与滚动惯性（增量） | [增量行为与验收（草案）](plans/2026-12-20-mobile-compact-workspace-spec.md) | [入口](tasks/TSK-145-mobile-shell.md) · [日程](tasks/TSK-146-mobile-agenda.md) · [任务库](tasks/TSK-147-mobile-library.md) |
| 手机任务库多规则排序 | [多规则排序行为与验收](plans/2026-12-22-mobile-multi-rule-sort-spec.md) | [任务库](tasks/TSK-147-mobile-library.md) · [跨端验收](tasks/TSK-148-mobile-form.md) |
| 工程协作、文档归档与验证证据 | [四阶段规格](plans/2026-12-15-engineering-governance-spec.md) | [TSK-125](tasks/TSK-125-engineering-governance.md) |
| 飞书同步可靠性与引擎收敛 | [实施规格](plans/2026-12-18-feishu-sync-quality-spec.md) | [TSK-057](tasks/TSK-057-sync-engine.md) |
| 双格式适配、任务数据层与任务管理架构 | [专项实施规格（草案）](plans/2026-12-19-task-format-data-architecture-spec.md) | [字段定义](tasks/TSK-103-field-table.md) · [诊断](tasks/TSK-104-field-errors.md) · [原文保真](tasks/TSK-105-field-range.md) |
| 甘特增量插入与身份一致性 | [插入与复用](plans/2026-12-13-gantt-incremental-insertion-spec.md) | [TSK-012](tasks/TSK-012-gantt-incremental-insertion.md) |
| 随想速记与历史记录、配置兼容 | [Memo 2.0 体验与分享规格](plans/2026-12-24-memo-2-sharing-spec.md) · [集成实施规格（草案）](plans/2026-12-23-memo-integration-spec.md) · [Thino 3.0.10 调研](plans/2026-12-23-thino-research.md) | [TSK-213](tasks/TSK-213-memo-capture.md) |

## 查历史和维护文档

- 按主题、时间或任务找历史资料，请从[归档导航](archive/README.md)进入。
- 核查历史缺陷时，先看[方案时间线](archive/timeline-2026-12-15.md#方案时间线)和[重点缺陷复核](archive/timeline-2026-12-15.md#重点缺陷复核)，再比对当前代码与行为测试。旧授权只适用于原会话。
- 新增技术稿、登记遗留项、核对链接和附件或归档前，请查[文档审计与移动流程](agents/documentation.md)。
